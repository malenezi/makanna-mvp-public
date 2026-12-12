"""Runs the system under test on a dataset split, offline, with the production components.

Same path as a live match run, minus core and HTTP: the CV is masked and the lexical extractor
suggests skills; profile, vacancy and reference-skill texts are composed as core releases them and
embedded through the model gateway; the composite scorer ranks each vacancy's candidates with the
scoring configuration; explanations are built and checked. Two skill modes: ``extracted`` (the
seeker accepts every plain suggestion) and ``confirmed`` (the seeker's confirmed skills equal the
generator's facts). No model is called except the configured embedder (stand-in or a verified
local copy), and nothing leaves the process.
"""

from __future__ import annotations

import hashlib
import math
import time
from dataclasses import dataclass, field
from typing import Any

from makanna_ai.evaluation.benchmark.data import BY_ID, SKILLS
from makanna_ai.evaluation.extraction_eval import WEAK, _Source
from makanna_ai.evaluation.harness.dataset import EvalProfile, EvalVacancy
from makanna_ai.extraction import LexicalSkillExtractor, load_lexicon
from makanna_ai.gateway import ModelGateway
from makanna_ai.jobs.core_client import EmbeddingInput, EmbeddingSegment, SkillItem
from makanna_ai.jobs.embed import INPUT_FORMAT, SKILL_INPUT_FORMAT, compose, compose_skill
from makanna_ai.jobs.match_vacancy import explain
from makanna_ai.masking.detectors import Recognizer, mask
from makanna_ai.masking.fingerprints import (
    KnownFingerprints,
    fingerprint,
    name_parts,
    normalize_identifier,
)
from makanna_ai.matching.scorer import score

BATCH = 16


@dataclass
class SystemRun:
    """Rankings and what was measured along the way, for one split and one skill mode."""

    rankings: dict[str, list[str]] = field(default_factory=dict)  # vacancy -> profile ids
    composite: dict[str, float] = field(default_factory=dict)
    extracted: dict[str, frozenset[str]] = field(default_factory=dict)
    masking: dict[str, int] = field(default_factory=lambda: {"identifiers": 0, "leaked": 0})
    masking_by_kind: dict[str, dict[str, int]] = field(default_factory=dict)
    # Same CVs masked by the rules and the recognizer alone, without the seeker's fingerprints.
    masking_without_fingerprints: dict[str, int] = field(
        default_factory=lambda: {"identifiers": 0, "leaked": 0}
    )
    reasons: dict[str, int] = field(default_factory=lambda: {"results": 0, "reasons": 0})
    min_reasons: int = 10**6
    score_ms: list[float] = field(default_factory=list)
    embed_ms: list[float] = field(default_factory=list)
    cost: float = 0.0
    embedding: dict[str, str] = field(default_factory=dict)
    versions: dict[str, str] = field(default_factory=dict)


def _labels(code: str) -> tuple[str, str]:
    s = BY_ID.get(code)
    return (s.ar, s.en) if s else (code, code)


def ref_of(vacancy_id: str, profile_id: str) -> str:
    """Pseudonymous ref as core builds it, so ties break in no systematic order (a readable id
    would always put a paired profile after its source)."""
    return hashlib.sha256(f"match:{vacancy_id}:{profile_id}".encode()).hexdigest()[:20]


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    return dot / (na * nb) if na and nb else 0.0


def _embed(
    gateway: ModelGateway, purpose: str, texts: list[str], fmt: str, run: SystemRun
) -> list[list[float]]:
    out: list[list[float]] = []
    for i in range(0, len(texts), BATCH):
        chunk = texts[i : i + BATCH]
        started = time.perf_counter()
        res = gateway.embed(purpose, chunk, fmt)
        elapsed = (time.perf_counter() - started) * 1000
        run.embed_ms += [elapsed / len(chunk)] * len(chunk)
        run.cost += res.call.cost
        run.embedding = {"model": res.call.model, "modelVersion": res.call.model_version}
        out += res.value
    return out


def _segments(skills: list[str]) -> EmbeddingInput:
    segs = tuple(EmbeddingSegment("skill", *_labels(c)) for c in sorted(skills))
    return EmbeddingInput("candidate", "eval", "0" * 64, segs)


def _title(title: str, recognizer: Recognizer | None) -> str:
    return mask(title, recognizer=recognizer).text


def seeker_fingerprints(p: EvalProfile) -> KnownFingerprints:
    """What core sends for this seeker (D-17, D-23): keyed fingerprints of the full name, each name
    part and the email, with a per-profile key here so the run is reproducible."""
    key = hashlib.sha256(f"eval-key:{p.id}".encode()).digest()
    values = [("PERSON", p.name), *(("PERSON", w) for w in name_parts(p.name)), ("EMAIL", p.email)]
    items = tuple(
        (kind, len(normalize_identifier(value).split()), fingerprint(key, value))
        for kind, value in values
    )
    return KnownFingerprints(key, items)


def _leaked(value: str, source: str, masked: str) -> bool:
    """True when no occurrence of the value was masked (a word can also occur in ordinary text)."""
    return masked.count(value) >= source.count(value)


def _identifiers(p: EvalProfile) -> dict[str, list[str]]:
    return {
        "name": [x for x in p.name.split() if len(x) > 2],
        "phone": [p.phone, p.phone.replace("+966", "0")],
        "email": [p.email],
    }


def run_system(
    vacancies: list[EvalVacancy],
    profiles: list[EvalProfile],
    gateway: ModelGateway,
    config: dict[str, Any],
    skills_mode: str = "extracted",
    recognizer: Recognizer | None = None,
) -> SystemRun:
    if skills_mode not in ("extracted", "confirmed"):
        raise ValueError(skills_mode)
    run = SystemRun()
    extractor = LexicalSkillExtractor(load_lexicon())
    run.versions = {"extractor": extractor.version, "lexicon": extractor.lexicon.version}
    # 1. Masking and extraction, per profile.
    skills_of: dict[str, list[str]] = {}
    for p in profiles:
        src = _Source(p.cv)
        masked = mask(src.text, fingerprints=seeker_fingerprints(p), recognizer=recognizer)
        plain = mask(src.text, recognizer=recognizer)
        for kind, values in _identifiers(p).items():
            k = run.masking_by_kind.setdefault(kind, {"identifiers": 0, "leaked": 0})
            for value in values:
                if value not in src.text:
                    continue
                leaked = int(_leaked(value, src.text, masked.text))
                k["identifiers"] += 1
                k["leaked"] += leaked
                run.masking["identifiers"] += 1
                run.masking["leaked"] += leaked
                run.masking_without_fingerprints["identifiers"] += 1
                run.masking_without_fingerprints["leaked"] += int(
                    _leaked(value, src.text, plain.text)
                )
        result = extractor.extract(masked, src, [(0, len(src.text), "body")])
        found = frozenset(s.skill for s in result.skills if not WEAK & set(s.flags))
        run.extracted[p.id] = found
        skills_of[p.id] = sorted(found if skills_mode == "extracted" else set(p.skills))
    # 2. Vectors: reference skills, profiles, vacancies (composed as core releases them).
    items = [SkillItem(s.id, s.ar, s.en) for s in SKILLS]
    skill_vec = dict(
        zip(
            [i.code for i in items],
            _embed(
                gateway, "embed_skills", [compose_skill(i) for i in items], SKILL_INPUT_FORMAT, run
            ),
            strict=True,
        )
    )
    profile_texts = [
        compose(_segments(skills_of[p.id]), _title(p.title, recognizer)) for p in profiles
    ]
    profile_vec = dict(
        zip(
            [p.id for p in profiles],
            _embed(gateway, "embed_candidate", profile_texts, INPUT_FORMAT, run),
            strict=True,
        )
    )
    vacancy_texts = [
        compose(_segments(list(v.required + v.preferred)), _title(v.title, recognizer))
        for v in vacancies
    ]
    vacancy_vec = dict(
        zip(
            [v.id for v in vacancies],
            _embed(gateway, "embed_vacancy", vacancy_texts, INPUT_FORMAT, run),
            strict=True,
        )
    )
    threshold = float(config["relatedSkillThreshold"])
    by_vacancy: dict[str, list[EvalProfile]] = {}
    for p in profiles:
        by_vacancy.setdefault(p.vacancy_id, []).append(p)
    # 3. Score and explain each vacancy's candidates.
    for v in vacancies:
        wanted = list(v.required + v.preferred)
        similarity = {
            w: {
                o: round(_cosine(skill_vec[w], skill_vec[o]), 6)
                for o in skill_vec
                if o != w and _cosine(skill_vec[w], skill_vec[o]) >= threshold
            }
            for w in wanted
        }
        similarity = {k: m for k, m in similarity.items() if m}
        codes = set(wanted) | {o for m in similarity.values() for o in m}
        candidates = [
            {
                "ref": ref_of(v.id, p.id),
                "skills": skills_of[p.id],
                "similarity": round(max(0.0, _cosine(profile_vec[p.id], vacancy_vec[v.id])), 6),
                "experienceYears": p.experience_years,
                "qualificationRank": p.qualification_rank,
                "languages": [{"code": c, "rank": r} for c, r in p.languages],
                "filters": {
                    "location": None,
                    "experience": p.experience_years >= v.experience_min,
                    "qualification": v.qualification_rank is None
                    or p.qualification_rank >= v.qualification_rank,
                },
            }
            for p in by_vacancy.get(v.id, [])
        ]
        match_input = {
            "inputFormat": "match-input-v1",
            "vacancyId": v.id,
            "config": config,
            "vacancy": {
                "required": list(v.required),
                "preferred": list(v.preferred),
                "experienceMin": v.experience_min,
                "experienceMax": None,
                "qualificationRank": v.qualification_rank,
                "languages": [{"code": c, "rank": r} for c, r in v.languages],
            },
            "skillSimilarity": similarity,
            "labels": {
                "skills": {c: dict(zip(("ar", "en"), _labels(c), strict=True)) for c in codes},
                "languages": {
                    "ar": {"ar": "العربية", "en": "Arabic"},
                    "en": {"ar": "الإنجليزية", "en": "English"},
                },
            },
            "embedding": run.embedding,
            "candidates": candidates,
        }
        started = time.perf_counter()
        out = score(match_input)
        explain(match_input, out)  # raises if any reason is ungrounded
        run.score_ms.append((time.perf_counter() - started) * 1000)
        run.versions |= {"scorer": out["scorer"], "explanations": out["explanations"]}
        back = {ref_of(v.id, p.id): p.id for p in by_vacancy.get(v.id, [])}
        run.rankings[v.id] = [back[r["ref"]] for r in out["results"]]
        for r in out["results"]:
            run.composite[back[r["ref"]]] = r["composite"]
            run.reasons["results"] += 1
            run.reasons["reasons"] += len(r["reasons"])
            run.min_reasons = min(run.min_reasons, len(r["reasons"]))
    return run
