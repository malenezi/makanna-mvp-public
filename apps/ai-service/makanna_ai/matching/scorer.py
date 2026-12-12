"""Composite score (ADR-012, AI-04): pure functions, no model, no randomness, no clock.

Five components, each in [0, 1], combined with versioned weights:

- required coverage: share of the vacancy's required skills the seeker holds; a related skill
  (reference-skill vectors at or above the configured threshold) earns partial credit;
- preferred coverage: the same over preferred skills;
- semantic similarity: cosine between the profile and vacancy vectors, clipped to [0, 1];
- experience relevance: years against the vacancy minimum (more than the maximum is not penalized);
- qualifications and languages: qualification level and each required language level met, averaged.

A component the vacancy does not use (no preferred skills, no minimum experience, no qualification
or language asked) is "not applicable" and the weights of the others are rescaled, so it neither
helps nor hurts. Scores only order the reviewer queue: nothing here excludes or rejects (BR-02).
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass, field
from typing import Any

from makanna_ai.matching.features import (
    CANDIDATE_FEATURES,
    VACANCY_FEATURES,
    FeatureNotAllowedError,
    check_keys,
)

SCORER_VERSION = "composite-v1"
COMPONENTS = (
    "requiredCoverage",
    "preferredCoverage",
    "semanticSimilarity",
    "experienceRelevance",
    "qualificationsLanguages",
)
MAX_CANDIDATES = 1000
MAX_SKILLS = 200


@dataclass(frozen=True)
class ScoringConfig:
    version: str
    weights: dict[str, float]
    related_skill_threshold: float
    related_skill_credit: float
    below_threshold: float

    @staticmethod
    def parse(raw: dict[str, Any]) -> ScoringConfig:
        w = raw["weights"]
        if set(w) != set(COMPONENTS):
            raise FeatureNotAllowedError("CONFIG_INVALID")
        weights = {k: float(w[k]) for k in COMPONENTS}
        if any(not math.isfinite(v) or v < 0 for v in weights.values()):
            raise FeatureNotAllowedError("CONFIG_INVALID")
        if abs(sum(weights.values()) - 1.0) > 1e-6:
            raise FeatureNotAllowedError("CONFIG_INVALID")
        cfg = ScoringConfig(
            str(raw["version"]),
            weights,
            float(raw["relatedSkillThreshold"]),
            float(raw["relatedSkillCredit"]),
            float(raw["belowThreshold"]),
        )
        for v in (cfg.related_skill_threshold, cfg.related_skill_credit, cfg.below_threshold):
            if not 0.0 <= v <= 1.0:
                raise FeatureNotAllowedError("CONFIG_INVALID")
        return cfg


@dataclass
class Coverage:
    score: float | None
    matched: list[str] = field(default_factory=list)
    related: list[dict[str, Any]] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)


def coverage(
    wanted: list[str],
    held: set[str],
    similarity: dict[str, dict[str, float]],
    cfg: ScoringConfig,
) -> Coverage:
    if not wanted:
        return Coverage(None)
    out = Coverage(0.0)
    total = 0.0
    for skill in sorted(wanted):
        if skill in held:
            out.matched.append(skill)
            total += 1.0
            continue
        best: tuple[float, str] | None = None
        for other, sim in sorted(similarity.get(skill, {}).items()):
            if other in held and sim >= cfg.related_skill_threshold:
                if best is None or sim > best[0]:
                    best = (sim, other)
        if best is not None and cfg.related_skill_credit > 0:
            out.related.append({"skill": skill, "via": best[1], "similarity": round(best[0], 4)})
            total += cfg.related_skill_credit
        else:
            out.missing.append(skill)
    out.score = total / len(wanted)
    return out


def experience_relevance(years: float | None, minimum: int | None) -> float | None:
    if minimum is None or minimum <= 0:
        return None
    if years is None or years <= 0:
        return 0.0
    return min(1.0, years / minimum)


def qualifications_languages(
    rank: int | None,
    wanted_rank: int | None,
    langs: dict[str, int],
    wanted_langs: list[dict[str, Any]],
) -> tuple[float | None, dict[str, Any]]:
    parts: list[float] = []
    detail: dict[str, Any] = {}
    if wanted_rank is not None and wanted_rank > 0:
        met = rank is not None and rank >= wanted_rank
        detail["qualificationMet"] = met
        parts.append(1.0 if met else 0.0)
    unmet: list[str] = []
    for lang in sorted(wanted_langs, key=lambda x: str(x["code"])):
        code, need = str(lang["code"]), int(lang["rank"])
        ok = langs.get(code, -1) >= need
        parts.append(1.0 if ok else 0.0)
        if not ok:
            unmet.append(code)
    if wanted_langs:
        detail["languagesUnmet"] = unmet
    if not parts:
        return None, detail
    return sum(parts) / len(parts), detail


def _num(v: Any, lo: float, hi: float) -> float:
    if isinstance(v, bool) or not isinstance(v, int | float) or not math.isfinite(v):
        raise FeatureNotAllowedError("INPUT_INVALID")
    return min(hi, max(lo, float(v)))


def _opt_int(v: Any) -> int | None:
    if v is None:
        return None
    if isinstance(v, bool) or not isinstance(v, int):
        raise FeatureNotAllowedError("INPUT_INVALID")
    return v


def _codes(v: Any) -> list[str]:
    if not isinstance(v, list) or len(v) > MAX_SKILLS or not all(isinstance(x, str) for x in v):
        raise FeatureNotAllowedError("INPUT_INVALID")
    return list(v)


def input_hash(match_input: dict[str, Any]) -> str:
    """Canonical JSON (sorted keys, no spaces): the same input always gives the same hash."""
    raw = json.dumps(match_input, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()


def score(match_input: dict[str, Any]) -> dict[str, Any]:
    """Scores and ranks every candidate of a match input. Raises ``FeatureNotAllowedError``."""
    cfg = ScoringConfig.parse(match_input["config"])
    vacancy = match_input["vacancy"]
    check_keys(vacancy, VACANCY_FEATURES)
    required, preferred = _codes(vacancy["required"]), _codes(vacancy.get("preferred", []))
    if not required:
        raise FeatureNotAllowedError("INPUT_INVALID")
    similarity_map: dict[str, dict[str, float]] = {
        str(k): {str(s): _num(x, -1.0, 1.0) for s, x in v.items()}
        for k, v in (match_input.get("skillSimilarity") or {}).items()
    }
    candidates = match_input["candidates"]
    if not isinstance(candidates, list) or len(candidates) > MAX_CANDIDATES:
        raise FeatureNotAllowedError("INPUT_INVALID")
    wanted_langs = vacancy.get("languages") or []
    exp_min = _opt_int(vacancy.get("experienceMin"))
    q_rank = _opt_int(vacancy.get("qualificationRank"))
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for c in candidates:
        check_keys(c, CANDIDATE_FEATURES)
        ref = c["ref"]
        if not isinstance(ref, str) or not ref or ref in seen:
            raise FeatureNotAllowedError("INPUT_INVALID")
        seen.add(ref)
        held = set(_codes(c["skills"]))
        req = coverage(required, held, similarity_map, cfg)
        pref = coverage(preferred, held, similarity_map, cfg)
        sem = _num(c["similarity"], 0.0, 1.0)
        years = c.get("experienceYears")
        exp = experience_relevance(None if years is None else _num(years, 0.0, 80.0), exp_min)
        langs = {str(x["code"]): int(x["rank"]) for x in (c.get("languages") or [])}
        ql, ql_detail = qualifications_languages(
            _opt_int(c.get("qualificationRank")), q_rank, langs, wanted_langs
        )
        components: dict[str, float | None] = {
            "requiredCoverage": req.score,
            "preferredCoverage": pref.score,
            "semanticSimilarity": sem,
            "experienceRelevance": exp,
            "qualificationsLanguages": ql,
        }
        applicable = {k: v for k, v in components.items() if v is not None}
        weight = sum(cfg.weights[k] for k in applicable)
        composite = (
            sum(cfg.weights[k] * v for k, v in applicable.items()) / weight if weight > 0 else 0.0
        )
        rows.append(
            {
                "ref": ref,
                "composite": round(composite, 6),
                "components": {
                    k: None if v is None else round(v, 6) for k, v in components.items()
                },
                "evidence": {
                    "requiredMatched": req.matched,
                    "requiredRelated": req.related,
                    "requiredMissing": req.missing,
                    "preferredMatched": pref.matched,
                    "preferredRelated": pref.related,
                    "preferredMissing": pref.missing,
                    **ql_detail,
                },
                "filters": c.get("filters") or {},
            }
        )
    # Deterministic order: composite, then required coverage, similarity and the stable ref.
    rows.sort(
        key=lambda r: (
            -r["composite"],
            -(r["components"]["requiredCoverage"] or 0.0),
            -r["components"]["semanticSimilarity"],
            r["ref"],
        )
    )
    for i, r in enumerate(rows, start=1):
        r["rank"] = i
        r["belowThreshold"] = r["composite"] < cfg.below_threshold
    return {
        "scorer": SCORER_VERSION,
        "configVersion": cfg.version,
        "inputHash": input_hash(match_input),
        "results": rows,
    }
