"""Vacancy extraction and classification suggestion (A03, T-05-06; AI-03, C3.5, C3.6).

Reads a vacancy's title and description (masked first, like any text on its way to a model) and
suggests, for the employer to confirm:

- skills linked to the taxonomy, each with evidence spans in the title or description, whether it
  was named or only inferred, a rule-based confidence, and whether the text marks it as required or
  preferred. Importance comes from a cue in the same clause or line ("يشترط", "يفضل", "required",
  "a plus") or from the section heading ("المتطلبات", "Nice to have"). When the text does not say,
  importance is left empty and flagged: the extractor never guesses it;
- up to three occupations, each with a score, a confidence category and the reasons behind it (the
  title names the occupation, the description names it, which of its core skills were found and
  which were not). The employer confirms the occupation; the job family follows from it in core.

Deterministic: same text, lexicon and configuration give the same output. No model is called and
nothing is ranked against candidates here. Everything is a suggestion (BR-06: only skills the
employer confirms are matched).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Literal

from makanna_ai.extraction.lexicon import Lexicon, Term, match_form, term_form
from makanna_ai.extraction.linker import BASE, LexicalSkillExtractor, _pattern
from makanna_ai.extraction.model import ExtractionConfig, MaskedText
from makanna_ai.ingestion.normalize import normalize

VACANCY_EXTRACTOR_VERSION = "vacancy-lexical-v1"

Importance = Literal["required", "preferred"]
Cue = Literal["required", "preferred", "not_required"]

VACANCY_FLAGS = (
    "inferred",  # only indicator terms support the skill
    "ambiguous_term",  # every supporting term is listed under more than one skill
    "negated",  # the text says the skill is not required ("لا يشترط", "not required")
    "mixed_evidence",  # some mentions are negated, others are not
    "low_confidence",  # below the configured suggestion threshold
    "importance_unstated",  # no cue and no section says required or preferred
    "importance_conflict",  # some mentions say required, others preferred
)
VACANCY_LIMITATIONS = (
    "lexical_matching_only",
    "sample_taxonomy",
    "identifier_spans_excluded",
    "inferred_skills_need_review",
    "skills_truncated",
    "evidence_truncated",
    "no_occupation_signal",  # nothing in the text points to an occupation: manual choice
)
REASON_CODES = (
    "title_names_occupation",
    "description_names_occupation",
    "core_skills_found",
    "core_skills_missing",
)

_VACANCY_HEADINGS: dict[str, tuple[str, ...]] = {
    "required": (
        "المتطلبات", "المتطلبات الأساسية", "المهارات المطلوبة", "المؤهلات المطلوبة", "الشروط",
        "شروط الوظيفة", "متطلبات الوظيفة", "requirements", "required skills",
        "required qualifications", "must have", "must-have", "minimum qualifications",
        "basic qualifications", "essential skills", "job requirements",
    ),
    "preferred": (
        "المهارات المفضلة", "المؤهلات المفضلة", "يفضل", "مميزات إضافية", "ميزات إضافية",
        "مهارات إضافية", "preferred skills", "preferred qualifications", "nice to have",
        "nice-to-have", "desirable skills", "bonus points", "additional skills",
    ),
    "responsibilities": (
        "المهام", "المسؤوليات", "المهام والمسؤوليات", "المهام الوظيفية", "الواجبات",
        "responsibilities", "duties", "key responsibilities", "what you will do",
    ),
    "skills": ("المهارات", "skills", "competencies"),
    "other": (
        "المزايا", "الراتب والمزايا", "عن الشركة", "عن المنشأة", "benefits", "about us",
        "about the company",
    ),
}  # fmt: skip
VACANCY_HEADINGS = {term_form(h): s for s, hs in _VACANCY_HEADINGS.items() for h in hs}

_CUES: dict[Cue, tuple[str, ...]] = {
    "not_required": (
        "غير مطلوب", "غير مطلوبة", "لا يشترط", "ليس شرطا", "غير إلزامي", "غير ضروري",
        "not required", "not necessary", "not mandatory", "no need for", "not essential",
    ),
    "required": (
        "يشترط", "يجب", "مطلوب", "مطلوبة", "إلزامي", "إلزامية", "ضروري", "ضرورية",
        "required", "must", "mandatory", "essential", "requires", "minimum",
    ),
    "preferred": (
        "يفضل", "من المستحسن", "مستحسن", "ميزة إضافية", "ميزة", "يعد ميزة", "تعتبر ميزة",
        "preferred", "nice to have", "a plus", "an advantage", "advantageous", "desirable",
        "bonus", "ideally",
    ),
}  # fmt: skip


def _cue_pattern(cue: str) -> re.Pattern[str]:
    form = term_form(cue)
    body = r"\s+".join(re.escape(w) for w in form.split())
    if re.match("[ء-ي]", form):
        body = rf"[وف]?{body}"  # attached conjunction: ويفضل، فيشترط
    return re.compile(rf"(?<![\w]){body}(?![\w])")


CUE_PATTERNS: tuple[tuple[Cue, re.Pattern[str]], ...] = tuple(
    (kind, _cue_pattern(c)) for kind, cs in _CUES.items() for c in cs
)
_CLAUSE_END = re.compile(r"[،,;؛.!؟?]")


@dataclass(frozen=True)
class VacancyConfig:
    """Provisional values (doc 16 rule: configuration, not code). Evaluation at Gate 1 decides."""

    extraction: ExtractionConfig = field(default_factory=ExtractionConfig)
    max_occupations: int = 3
    occupation_min_score: float = 0.15
    category_high: float = 0.75
    category_medium: float = 0.45

    def __post_init__(self) -> None:
        if not 1 <= self.max_occupations <= 10:
            raise ValueError("max_occupations out of range")
        if not 0 < self.occupation_min_score <= self.category_medium <= self.category_high <= 1:
            raise ValueError("occupation thresholds must be ascending within (0, 1]")


class VacancyText:
    """Title and description as one normalized text with an offset map back to each part."""

    SEPARATOR = "\n\n"

    def __init__(self, title: str, description: str) -> None:
        self.title = title
        self.description = description
        self._desc_offset = len(title) + len(self.SEPARATOR)
        self.text, self._offsets = normalize(title + self.SEPARATOR + description)
        split = next(
            (i for i, o in enumerate(self._offsets) if o >= self._desc_offset), len(self.text)
        )
        self.segments: list[tuple[int, int, str]] = []
        if split > 0:
            self.segments.append((0, split, "title"))
        if split < len(self.text):
            self.segments.append((split, len(self.text), "description"))

    def to_original(self, start: int, end: int) -> tuple[int, int]:
        """Span in ``title + SEPARATOR + description`` as received."""
        return self._offsets[start], self._offsets[end - 1] + 1

    def to_part(self, start: int, end: int) -> tuple[str, int, int] | None:
        """(part, start, end) in the original title or description; None if the span crosses."""
        o_start, o_end = self.to_original(start, end)
        if o_end <= len(self.title):
            return "title", o_start, o_end
        if o_start >= self._desc_offset:
            return "description", o_start - self._desc_offset, o_end - self._desc_offset
        return None


@dataclass(frozen=True)
class VacancyEvidence:
    mode: str
    kind: str
    term: str  # lexicon text
    part: str  # title | description
    start: int  # span in the original part, as the employer wrote it
    end: int
    section: str  # required | preferred | responsibilities | skills | other
    cue: Cue | None
    context: str  # masked text around the span
    flags: tuple[str, ...] = ()

    def to_wire(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "kind": self.kind,
            "term": self.term,
            "part": self.part,
            "start": self.start,
            "end": self.end,
            "section": self.section,
            "cue": self.cue,
            "context": self.context,
            "flags": list(self.flags),
        }


@dataclass(frozen=True)
class VacancySkill:
    skill: str
    mode: str
    confidence: float
    status: str
    importance: Importance | None
    importance_basis: str  # cue | section | none
    flags: tuple[str, ...]
    evidence: tuple[VacancyEvidence, ...]

    def to_wire(self) -> dict[str, Any]:
        return {
            "skill": self.skill,
            "mode": self.mode,
            "confidence": self.confidence,
            "status": self.status,
            "importance": self.importance,
            "importanceBasis": self.importance_basis,
            "flags": list(self.flags),
            "evidence": [e.to_wire() for e in self.evidence],
        }


@dataclass(frozen=True)
class OccupationSuggestion:
    occupation: str
    family: str
    score: float
    category: str  # high | medium | low
    reasons: tuple[dict[str, Any], ...]

    def to_wire(self) -> dict[str, Any]:
        return {
            "occupation": self.occupation,
            "family": self.family,
            "score": self.score,
            "category": self.category,
            "reasons": [dict(r) for r in self.reasons],
        }


@dataclass
class VacancyExtraction:
    extractor: str
    lexicon: str
    taxonomy_version: str
    skills: list[VacancySkill]
    occupations: list[OccupationSuggestion]
    limitations: list[str]
    thresholds: dict[str, float]

    def counts(self) -> dict[str, int]:
        return {
            "skills": len(self.skills),
            "suggested": sum(1 for s in self.skills if s.status == "suggested"),
            "needsReview": sum(1 for s in self.skills if s.status == "needs_review"),
            "required": sum(1 for s in self.skills if s.importance == "required"),
            "preferred": sum(1 for s in self.skills if s.importance == "preferred"),
            "importanceUnstated": sum(1 for s in self.skills if s.importance is None),
            "occupations": len(self.occupations),
        }

    def to_wire(self) -> dict[str, Any]:
        return {
            "extractor": self.extractor,
            "lexicon": self.lexicon,
            "taxonomyVersion": self.taxonomy_version,
            "thresholds": dict(self.thresholds),
            "limitations": list(self.limitations),
            "skills": [s.to_wire() for s in self.skills],
            "occupations": [o.to_wire() for o in self.occupations],
        }


class VacancyExtractor:
    version = VACANCY_EXTRACTOR_VERSION

    def __init__(self, lexicon: Lexicon, config: VacancyConfig | None = None) -> None:
        self.lexicon = lexicon
        self.config = config or VacancyConfig()
        self._linker = LexicalSkillExtractor(lexicon, self.config.extraction, VACANCY_HEADINGS)
        self._occupation_patterns = [
            (o.code, t, _pattern(t)) for o in lexicon.occupations for t in o.terms
        ]
        self._occupations = {o.code: o for o in lexicon.occupations}

    # -- importance -------------------------------------------------------------------------------

    @staticmethod
    def _cues_in(folded: str, a: int, b: int) -> list[tuple[int, Cue]]:
        """Cues in ``folded[a:b]`` as (position, kind); a "not required" cue hides the "required"
        inside it."""
        found: list[tuple[int, int, Cue]] = []
        for kind, rx in CUE_PATTERNS:
            for hit in rx.finditer(folded, a, b):
                found.append((hit.start(), hit.end(), kind))
        negs = [(s, e) for s, e, k in found if k == "not_required"]
        out = [
            (s, k)
            for s, e, k in found
            if k == "not_required" or not any(ns <= s and e <= ne for ns, ne in negs)
        ]
        return sorted(set(out))

    def _cue_for(self, folded: str, start: int, end: int) -> Cue | None:
        line_a = folded.rfind("\n", 0, start) + 1
        line_b = folded.find("\n", end)
        line_b = len(folded) if line_b < 0 else line_b
        # The clause holding the mention first, then the whole line.
        ends = [m.start() for m in _CLAUSE_END.finditer(folded, line_a, line_b)]
        clause_a = max([line_a, *[p + 1 for p in ends if p < start]])
        clause_b = min([line_b, *[p for p in ends if p >= end]])
        for a, b in ((clause_a, clause_b), (line_a, line_b)):
            cues = self._cues_in(folded, a, b)
            kinds = {k for _, k in cues}
            if not kinds:
                continue
            if "not_required" in kinds:
                return "not_required"
            if len(kinds) == 1:
                return next(iter(kinds))
            # Both required and preferred: the nearest cue before the mention, else after it.
            before = [(p, k) for p, k in cues if p < start]
            return before[-1][1] if before else cues[0][1]
        return None

    # -- skills -----------------------------------------------------------------------------------

    def _skills(self, masked: MaskedText, source: VacancyText) -> tuple[list[VacancySkill], bool]:
        folded = match_form(masked.text)
        by_skill: dict[str, list[VacancyEvidence]] = {}
        for m_start, m_end, skill, ev in self._linker.located_evidence(
            masked, source, source.segments
        ):
            part = source.to_part(ev.start, ev.end)
            if part is None:
                continue
            cue = self._cue_for(folded, m_start, m_end)
            flags = [f for f in ev.flags if f in ("ambiguous_term", "negated")]
            if cue == "not_required" and "negated" not in flags:
                flags.append("negated")
            by_skill.setdefault(skill, []).append(
                VacancyEvidence(
                    mode=ev.mode,
                    kind=ev.kind,
                    term=ev.term,
                    part=part[0],
                    start=part[1],
                    end=part[2],
                    section=ev.section,
                    cue=cue,
                    context=ev.context,
                    flags=tuple(flags),
                )
            )
        truncated = any(len(v) > self.config.extraction.max_evidence for v in by_skill.values())
        skills = [self._suggest(s, ev) for s, ev in by_skill.items()]
        skills.sort(key=lambda s: (-s.confidence, s.skill))
        return skills, truncated

    def _suggest(self, skill: str, evidence: list[VacancyEvidence]) -> VacancySkill:
        cfg = self.config.extraction
        positive = [e for e in evidence if "negated" not in e.flags]
        basis = positive or evidence
        flags: list[str] = []
        if positive and len(positive) < len(evidence):
            flags.append("mixed_evidence")
        elif not positive:
            flags.append("negated")
        if all("ambiguous_term" in e.flags for e in basis):
            flags.append("ambiguous_term")
        explicit = [e for e in basis if e.mode == "explicit"]
        if explicit:
            mode = "explicit"
            conf = max(BASE[e.kind] for e in explicit)
            conf = min(0.97, conf + min(0.04, 0.02 * (len(explicit) - 1)))
        else:
            mode = "inferred"
            flags.append("inferred")
            conf = min(0.70, 0.60 + 0.05 * (len({e.term for e in basis}) - 1))
        caps = {"ambiguous_term": 0.50, "mixed_evidence": 0.60, "negated": 0.20}
        for f in flags:
            if f in caps:
                conf = min(conf, caps[f])
        conf = round(conf, 3)
        if conf < cfg.suggest_min:
            flags.append("low_confidence")
        importance, how = self._importance(positive)
        if importance is None and positive:
            unstated = how == "none"
            flags.append("importance_unstated" if unstated else "importance_conflict")
            how = "none"
        status = (
            "suggested"
            if mode == "explicit" and not flags and conf >= cfg.review_below
            else "needs_review"
        )
        ordered = sorted(
            evidence, key=lambda e: ("negated" in e.flags, e.mode != "explicit", e.part, e.start)
        )
        return VacancySkill(
            skill=skill,
            mode=mode,
            confidence=conf,
            status=status,
            importance=importance,
            importance_basis=how,
            flags=tuple(dict.fromkeys(flags)),
            evidence=tuple(ordered[: cfg.max_evidence]),
        )

    @staticmethod
    def _importance(positive: list[VacancyEvidence]) -> tuple[Importance | None, str]:
        """(importance, basis). Basis "conflict" when mentions disagree (importance left empty)."""
        by_cue = {e.cue for e in positive if e.cue in ("required", "preferred")}
        if len(by_cue) == 1:
            return by_cue.pop(), "cue"
        if len(by_cue) > 1:
            return None, "conflict"
        by_section = {e.section for e in positive if e.section in ("required", "preferred")}
        if len(by_section) == 1:
            return by_section.pop(), "section"  # type: ignore[return-value]
        if len(by_section) > 1:
            return None, "conflict"
        return None, "none"

    # -- occupations ------------------------------------------------------------------------------

    def _occupation_hits(
        self, masked: MaskedText, source: VacancyText
    ) -> dict[str, list[tuple[str, Term]]]:
        folded = match_form(masked.text)
        found: list[tuple[int, int, str, Term]] = []
        for code, term, rx in self._occupation_patterns:
            for hit in rx.finditer(folded):
                found.append((hit.start(), hit.end(), code, term))
        # Longest name wins ("محاسب حسابات دائنة" over "محاسب" inside it).
        found.sort(key=lambda f: (f[0], -(f[1] - f[0]), f[2]))
        kept: list[tuple[int, int, str, Term]] = []
        for f in found:
            inside = any(
                k[0] <= f[0] and f[1] <= k[1] and (k[1] - k[0]) > (f[1] - f[0]) for k in kept
            )
            if not inside:
                kept.append(f)
        out: dict[str, list[tuple[str, Term]]] = {}
        for start, end, code, term in kept:
            mapped = masked.to_source(start, end)
            if mapped is None:
                continue
            part = source.to_part(*mapped)
            if part is not None:
                out.setdefault(code, []).append((part[0], term))
        return out

    def _occupations_for(
        self, masked: MaskedText, source: VacancyText, skills: list[VacancySkill]
    ) -> list[OccupationSuggestion]:
        cfg = self.config
        found = {s.skill for s in skills if "negated" not in s.flags}
        hits = self._occupation_hits(masked, source)
        out: list[OccupationSuggestion] = []
        for code, occ in self._occupations.items():
            reasons: list[dict[str, Any]] = []
            score = 0.0
            title = [t for p, t in hits.get(code, []) if p == "title"]
            desc = [t for p, t in hits.get(code, []) if p == "description"]
            if title:
                best = min(title, key=lambda t: (t.kind != "label", t.text))
                score += 0.55 if best.kind == "label" else 0.50
                reasons.append(
                    {"code": "title_names_occupation", "term": best.text, "kind": best.kind}
                )
            elif desc:
                best = min(desc, key=lambda t: (t.kind != "label", t.text))
                score += 0.15
                reasons.append(
                    {"code": "description_names_occupation", "term": best.text, "kind": best.kind}
                )
            core = list(occ.skills)
            have = [s for s in core if s in found]
            if core and have:
                score += 0.40 * len(have) / len(core)
                reasons.append({"code": "core_skills_found", "skills": have, "total": len(core)})
            if score < cfg.occupation_min_score:
                continue
            missing = [s for s in core if s not in found]
            if missing:
                reasons.append({"code": "core_skills_missing", "skills": missing})
            score = round(min(score, 0.95), 3)
            category = (
                "high"
                if score >= cfg.category_high
                else "medium"
                if score >= cfg.category_medium
                else "low"
            )
            out.append(OccupationSuggestion(code, occ.family, score, category, tuple(reasons)))
        out.sort(key=lambda o: (-o.score, o.occupation))
        return out[: cfg.max_occupations]

    # -- entry point ------------------------------------------------------------------------------

    def extract(self, masked: MaskedText, source: VacancyText) -> VacancyExtraction:
        skills, truncated = self._skills(masked, source)
        limitations = ["lexical_matching_only"]
        if self.lexicon.sample:
            limitations.append("sample_taxonomy")
        if getattr(masked, "replaced", None):
            limitations.append("identifier_spans_excluded")
        if truncated:
            limitations.append("evidence_truncated")
        if len(skills) > self.config.extraction.max_skills:
            skills = skills[: self.config.extraction.max_skills]
            limitations.append("skills_truncated")
        if any(s.mode == "inferred" for s in skills):
            limitations.append("inferred_skills_need_review")
        occupations = self._occupations_for(masked, source, skills)
        if not occupations:
            limitations.append("no_occupation_signal")
        cfg = self.config
        return VacancyExtraction(
            extractor=self.version,
            lexicon=self.lexicon.version,
            taxonomy_version=self.lexicon.taxonomy_version,
            skills=skills,
            occupations=occupations,
            limitations=limitations,
            thresholds={
                "reviewBelow": cfg.extraction.review_below,
                "suggestMin": cfg.extraction.suggest_min,
                "occupationMinScore": cfg.occupation_min_score,
                "categoryHigh": cfg.category_high,
                "categoryMedium": cfg.category_medium,
            },
        )
