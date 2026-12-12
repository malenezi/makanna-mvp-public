"""Lexical skill linker, extraction v0 (A03, increment 3 design §3).

Deterministic: the same masked text, lexicon and configuration always give the same result. It reads
only the masked text, links lexicon terms to taxonomy skills, and maps every match back through the
masking map to the normalized and the extracted text. A match that touches a masking placeholder is
dropped, so evidence never points at an identifier. No model is called and no ranking is made: the
output is a list of suggestions for the seeker to confirm.

Confidence is a documented rule, not a learned score (provisional, Gate 1 evaluation decides):
label 0.90, alias 0.85, acronym 0.80; +0.03 when named under a skills heading; +0.02 per further
explicit mention (at most +0.04); cap 0.97. Indicator terms only: 0.60, +0.05 per further distinct
indicator (at most 0.70). Caps when the evidence is weak: ambiguous 0.50, training or education
only 0.70, mixed 0.60, aspirational 0.35, negated 0.20.
"""

from __future__ import annotations

import re
from bisect import bisect_right
from collections.abc import Iterable
from dataclasses import dataclass

from makanna_ai.extraction.lexicon import Lexicon, Term, match_form, term_form
from makanna_ai.extraction.model import (
    Evidence,
    ExtractionConfig,
    ExtractionResult,
    MaskedText,
    SkillSuggestion,
    SourceText,
)
from makanna_ai.masking.detectors import PLACEHOLDER

EXTRACTOR_VERSION = "lexical-v1"

BASE = {"label": 0.90, "alias": 0.85, "acronym": 0.80}
SKILLS_SECTION_BONUS = 0.03
REPEAT_BONUS, REPEAT_MAX = 0.02, 0.04
EXPLICIT_CAP = 0.97
INFERRED_BASE, INFERRED_STEP, INFERRED_CAP = 0.60, 0.05, 0.70
CAPS = {
    "ambiguous_term": 0.50,
    "training_or_education_only": 0.70,
    "mixed_evidence": 0.60,
    "aspirational": 0.35,
    "negated": 0.20,
}

_HEADINGS: dict[str, tuple[str, ...]] = {
    "skills": (
        "المهارات", "مهارات", "المهارات الفنية", "المهارات التقنية", "المهارات الأساسية",
        "skills", "technical skills", "core skills", "key skills", "competencies",
    ),
    "experience": (
        "الخبرات", "الخبرة", "الخبرات العملية", "الخبرة العملية", "الخبرات المهنية",
        "experience", "work experience", "professional experience", "employment history",
    ),
    "education": (
        "التعليم", "المؤهلات", "المؤهلات العلمية", "المؤهل العلمي",
        "education", "qualifications", "academic qualifications",
    ),
    "training": (
        "الدورات", "الدورات التدريبية", "التدريب", "الشهادات", "الشهادات المهنية",
        "courses", "training", "certifications", "certificates",
    ),
}  # fmt: skip
HEADINGS = {term_form(h): section for section, hs in _HEADINGS.items() for h in hs}

# Cues that change what a mention means. Looked for in the same line, shortly before the mention.
_NEGATION = (
    "لا أجيد", "لا اجيد", "لا أعرف", "ليس لدي", "ليست لدي", "لا أملك", "بدون خبرة", "دون خبرة",
    "لم أعمل", "غير ملم", "no experience", "not familiar", "unfamiliar with", "without experience",
    "never used", "never worked", "no knowledge", "lack of", "not experienced",
)  # fmt: skip
_ASPIRATION = (
    "أرغب في تعلم", "أتطلع إلى تعلم", "أود تعلم", "أسعى لتعلم", "مهتم بتعلم", "أخطط لتعلم",
    "want to learn", "would like to learn", "interested in learning", "hope to learn",
    "plan to learn", "aspire to learn",
)  # fmt: skip
NEGATION = tuple(term_form(c) for c in _NEGATION)
ASPIRATION = tuple(term_form(c) for c in _ASPIRATION)
CUE_WINDOW = 40

_AR_LETTER = re.compile("[ء-ي]")


@dataclass(frozen=True)
class _Match:
    term: Term
    start: int  # masked text
    end: int


def _pattern(term: Term) -> re.Pattern[str]:
    if term.kind == "acronym":
        return re.compile(rf"(?<![A-Za-z0-9]){re.escape(term.form)}(?![A-Za-z0-9])")
    words = [re.escape(w) for w in term.form.split()]
    body = r"\s+".join(words)
    if _AR_LETTER.match(term.form):
        # Attached conjunction and preposition (و، ف، ب، ك، ل); ل + ال is written لل.
        alts = [rf"(?:[وف]?[بكل]?){body}"]
        if term.form.startswith("ال") and len(words[0]) > 2:
            rest = r"\s+".join([re.escape(term.form.split()[0][2:]), *words[1:]])
            alts.append(rf"[وف]?لل{rest}")
        body = "(?:" + "|".join(alts) + ")"
    return re.compile(rf"(?<![\w]){body}(?![\w])")


class LexicalSkillExtractor:
    version = EXTRACTOR_VERSION

    def __init__(
        self,
        lexicon: Lexicon,
        config: ExtractionConfig | None = None,
        headings: dict[str, str] | None = None,
    ) -> None:
        self.lexicon = lexicon
        self.config = config or ExtractionConfig()
        # Section headings (matching form → section name). CV headings by default; the vacancy
        # extractor passes its own (requirements, preferred, responsibilities).
        self.headings = HEADINGS if headings is None else headings
        self._ambiguous = lexicon.ambiguous()
        self._patterns = [(t, _pattern(t)) for t in lexicon.terms]

    # -- matching -------------------------------------------------------------------------------

    def _matches(self, masked: str) -> list[_Match]:
        folded = match_form(masked)
        found: list[_Match] = []
        for term, rx in self._patterns:
            haystack = masked if term.kind == "acronym" else folded
            for hit in rx.finditer(haystack):
                found.append(_Match(term, hit.start(), hit.end()))
        # The longest phrase wins: a match inside a longer one (any skill) is dropped. Equal spans
        # (an ambiguous term) are all kept and flagged.
        found.sort(key=lambda m: (m.start, -(m.end - m.start), m.term.skill, m.term.kind))
        kept: list[_Match] = []
        for m in found:
            inside = any(
                k.start <= m.start and m.end <= k.end and (k.end - k.start) > (m.end - m.start)
                for k in kept
            )
            if not inside:
                kept.append(m)
        return kept

    # -- context ----------------------------------------------------------------------------------

    def _sections(self, masked: str) -> list[tuple[int, str]]:
        """(line start, section) for each heading line, in order."""
        out: list[tuple[int, str]] = []
        pos = 0
        for line in masked.split("\n"):
            # A heading on its own line ("Skills"), or leading a line ("Skills: Payroll, CRM").
            head = line.split(":", 1)[0] if ":" in line else line
            key = term_form(head.strip().strip("：-–—•*#").strip())
            if key in self.headings and len(key.split()) <= 4:
                out.append((pos, self.headings[key]))
            pos += len(line) + 1
        return out

    @staticmethod
    def _section_at(sections: list[tuple[int, str]], pos: int) -> str:
        i = bisect_right([s for s, _ in sections], pos) - 1
        return sections[i][1] if i >= 0 else "other"

    @staticmethod
    def _cues(folded: str, start: int) -> tuple[str, ...]:
        line_start = folded.rfind("\n", 0, start) + 1
        before = folded[max(line_start, start - CUE_WINDOW) : start]
        flags: list[str] = []
        if any(c in before for c in NEGATION):
            flags.append("negated")
        if any(c in before for c in ASPIRATION):
            flags.append("aspirational")
        return tuple(flags)

    def _context(self, masked: str, start: int, end: int) -> str:
        n = self.config.context_chars
        a, b = max(0, start - n), min(len(masked), end + n)
        # Never cut a placeholder in half: widen to include it whole, or the snippet could not be
        # told apart from text.
        for m in PLACEHOLDER.finditer(masked, max(0, a - 20), min(len(masked), b + 20)):
            if m.start() < a < m.end():
                a = m.start()
            if m.start() < b < m.end():
                b = m.end()
        snippet = " ".join(masked[a:b].split())
        prefix = "…" if a > 0 else ""
        suffix = "…" if b < len(masked) else ""
        return f"{prefix}{snippet}{suffix}"

    # -- extraction -------------------------------------------------------------------------------

    def located_evidence(
        self, masked: MaskedText, source: SourceText, segments: list[tuple[int, int, str]]
    ) -> list[tuple[int, int, str, Evidence]]:
        """Every usable match as (masked start, masked end, skill, evidence), in text order.

        Matches that touch a masking placeholder are dropped. Shared by the CV and vacancy
        extractors."""
        text = masked.text
        folded = match_form(text)
        sections = self._sections(text)
        seg_starts = [s for s, _, _ in segments]
        out: list[tuple[int, int, str, Evidence]] = []
        for m in self._matches(text):
            mapped = masked.to_source(m.start, m.end)
            if mapped is None:
                continue  # touches a placeholder: never evidence
            n_start, n_end = mapped
            o_start, o_end = source.to_original(n_start, n_end)
            i = bisect_right(seg_starts, n_start) - 1
            seg = segments[i][2] if i >= 0 and n_start < segments[i][1] else "body"
            flags = list(self._cues(folded, m.start))
            if m.term.form in self._ambiguous:
                flags.append("ambiguous_term")
            ev = Evidence(
                mode="inferred" if m.term.kind == "indicator" else "explicit",
                kind=m.term.kind,
                term=m.term.text,
                start=n_start,
                end=n_end,
                original_start=o_start,
                original_end=o_end,
                source=seg,
                section=self._section_at(sections, m.start),
                context=self._context(text, m.start, m.end),
                flags=tuple(flags),
            )
            out.append((m.start, m.end, m.term.skill, ev))
        return out

    def extract(
        self, masked: MaskedText, source: SourceText, segments: list[tuple[int, int, str]]
    ) -> ExtractionResult:
        by_skill: dict[str, list[Evidence]] = {}
        for _, _, skill, ev in self.located_evidence(masked, source, segments):
            by_skill.setdefault(skill, []).append(ev)
        limitations = ["lexical_matching_only"]
        if self.lexicon.sample:
            limitations.append("sample_taxonomy")
        if getattr(masked, "replaced", None):
            limitations.append("identifier_spans_excluded")
        suggestions = [self._suggest(skill, ev) for skill, ev in by_skill.items()]
        suggestions.sort(key=lambda s: (-s.confidence, s.skill))
        if any(len(ev) > self.config.max_evidence for ev in by_skill.values()):
            limitations.append("evidence_truncated")
        if len(suggestions) > self.config.max_skills:
            suggestions = suggestions[: self.config.max_skills]
            limitations.append("skills_truncated")
        if any(s.mode == "inferred" for s in suggestions):
            limitations.append("inferred_skills_need_review")
        return ExtractionResult(
            extractor=self.version,
            lexicon=self.lexicon.version,
            taxonomy_version=self.lexicon.taxonomy_version,
            skills=suggestions,
            limitations=limitations,
            thresholds={
                "reviewBelow": self.config.review_below,
                "suggestMin": self.config.suggest_min,
            },
        )

    def _suggest(self, skill: str, evidence: list[Evidence]) -> SkillSuggestion:
        weak = {"negated", "aspirational"}
        positive = [e for e in evidence if not weak & set(e.flags)]
        flags: list[str] = []
        basis = positive or evidence
        if positive and len(positive) < len(evidence):
            flags.append("mixed_evidence")
        elif not positive:
            flags.extend(sorted(weak & {f for e in evidence for f in e.flags}))
        explicit = [e for e in basis if e.mode == "explicit"]
        if all("ambiguous_term" in e.flags for e in basis):
            flags.append("ambiguous_term")
        if all(e.section in ("training", "education") for e in basis):
            flags.append("training_or_education_only")
        if explicit:
            mode = "explicit"
            conf = max(BASE[e.kind] for e in explicit)
            if any(e.section == "skills" for e in explicit):
                conf += SKILLS_SECTION_BONUS
            conf += min(REPEAT_MAX, REPEAT_BONUS * (len(explicit) - 1))
            conf = min(conf, EXPLICIT_CAP)
        else:
            mode = "inferred"
            flags.append("inferred")
            distinct = len({e.term for e in basis})
            conf = min(INFERRED_CAP, INFERRED_BASE + INFERRED_STEP * (distinct - 1))
        for f in flags:
            if f in CAPS:
                conf = min(conf, CAPS[f])
        conf = round(conf, 3)
        if conf < self.config.suggest_min:
            flags.append("low_confidence")
        status = (
            "suggested"
            if mode == "explicit" and not flags and conf >= self.config.review_below
            else "needs_review"
        )
        # Explicit, positive evidence first; then by position. Capped per skill.
        ordered = sorted(
            evidence,
            key=lambda e: (bool(weak & set(e.flags)), e.mode != "explicit", e.start),
        )
        return SkillSuggestion(
            skill=skill,
            mode=mode,  # type: ignore[arg-type]
            confidence=conf,
            status=status,  # type: ignore[arg-type]
            flags=tuple(dict.fromkeys(flags)),
            evidence=tuple(ordered[: self.config.max_evidence]),
        )


def segments_of(items: Iterable[object]) -> list[tuple[int, int, str]]:
    """(start, end, source) from ingestion segments, for evidence locations."""
    out = [(int(s.start), int(s.end), str(s.source)) for s in items]  # type: ignore[attr-defined]
    return sorted(out)
