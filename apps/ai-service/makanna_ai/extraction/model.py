"""Extraction results (A03): suggested skills with evidence spans, confidence and limitations.

Nothing here is an established fact about a person. Every skill is a suggestion that the seeker
confirms or dismisses; ``status`` only says whether it can be offered plainly (``suggested``) or
must be shown as something to check (``needs_review``), with the reasons in ``flags``.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

Mode = Literal["explicit", "inferred"]
Status = Literal["suggested", "needs_review"]

# Stable flag vocabulary (core accepts only these).
FLAGS = (
    "inferred",  # only indicator terms support the skill
    "ambiguous_term",  # every supporting term is listed under more than one skill
    "negated",  # the text says the person lacks the skill ("no experience in ...")
    "aspirational",  # the text says the person wants to learn it
    "mixed_evidence",  # some mentions are negated or aspirational, others are not
    "training_or_education_only",  # mentioned only under courses, training or education
    "low_confidence",  # below the configured suggestion threshold
)
LIMITATIONS = (
    "lexical_matching_only",  # no semantic model: paraphrases outside the lexicon are missed
    "sample_taxonomy",  # the lexicon belongs to a development sample taxonomy (OD-06 open)
    "identifier_spans_excluded",  # text replaced by masking placeholders is never used as evidence
    "inferred_skills_need_review",
    "skills_truncated",
    "evidence_truncated",
    "ocr_not_available",  # scanned pages were not read (OCR not built yet)
)


@dataclass(frozen=True)
class ExtractionConfig:
    """Provisional values (increment 3 design §5): evaluation at Gate 1 decides the real ones."""

    review_below: float = 0.75
    suggest_min: float = 0.50
    max_skills: int = 60
    max_evidence: int = 5
    context_chars: int = 80

    def __post_init__(self) -> None:
        if not 0 <= self.suggest_min <= self.review_below <= 1:
            raise ValueError("thresholds must satisfy 0 <= suggest_min <= review_below <= 1")
        if not 1 <= self.max_skills <= 200 or not 1 <= self.max_evidence <= 20:
            raise ValueError("limits out of range")
        if not 20 <= self.context_chars <= 200:
            raise ValueError("context_chars out of range")


@dataclass(frozen=True)
class Evidence:
    mode: Mode
    kind: str  # label | alias | acronym | indicator
    term: str  # the lexicon term that matched (lexicon text, not CV text)
    start: int  # span in the normalized text (core's stored ``text`` artifact)
    end: int
    original_start: int  # span in the text as extracted from the file
    original_end: int
    source: str  # page or document part ("page:2", "body")
    section: str  # skills | experience | education | training | other
    context: str  # the masked text around the span: placeholders, never identifiers
    flags: tuple[str, ...] = ()

    def to_wire(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "kind": self.kind,
            "term": self.term,
            "start": self.start,
            "end": self.end,
            "originalStart": self.original_start,
            "originalEnd": self.original_end,
            "source": self.source,
            "section": self.section,
            "context": self.context,
            "flags": list(self.flags),
        }


@dataclass(frozen=True)
class SkillSuggestion:
    skill: str
    mode: Mode
    confidence: float
    status: Status
    flags: tuple[str, ...]
    evidence: tuple[Evidence, ...]

    def to_wire(self) -> dict[str, Any]:
        return {
            "skill": self.skill,
            "mode": self.mode,
            "confidence": self.confidence,
            "status": self.status,
            "flags": list(self.flags),
            "evidence": [e.to_wire() for e in self.evidence],
        }


@dataclass
class ExtractionResult:
    extractor: str
    lexicon: str
    taxonomy_version: str
    skills: list[SkillSuggestion]
    limitations: list[str] = field(default_factory=list)
    thresholds: dict[str, float] = field(default_factory=dict)

    def counts(self) -> dict[str, int]:
        """Content-free summary for job results and audit."""
        return {
            "skills": len(self.skills),
            "suggested": sum(1 for s in self.skills if s.status == "suggested"),
            "needsReview": sum(1 for s in self.skills if s.status == "needs_review"),
            "explicit": sum(1 for s in self.skills if s.mode == "explicit"),
            "inferred": sum(1 for s in self.skills if s.mode == "inferred"),
        }

    def to_wire(self) -> dict[str, Any]:
        return {
            "extractor": self.extractor,
            "lexicon": self.lexicon,
            "taxonomyVersion": self.taxonomy_version,
            "thresholds": dict(self.thresholds),
            "limitations": list(self.limitations),
            "skills": [s.to_wire() for s in self.skills],
        }


class SourceText(Protocol):
    """The unmasked text the masked text came from (an ingestion result, later a vacancy text)."""

    text: str

    def to_original(self, start: int, end: int) -> tuple[int, int]: ...


class MaskedText(Protocol):
    text: str

    def to_source(self, start: int, end: int) -> tuple[int, int] | None: ...


class SkillExtractor(Protocol):
    """Any extractor (lexical today; an LLM or NER-assisted one later) returns the same result shape
    and must emit only spans that exist in the source. Replacing it changes no caller."""

    version: str

    def extract(
        self, masked: MaskedText, source: SourceText, segments: list[tuple[int, int, str]]
    ) -> ExtractionResult: ...
