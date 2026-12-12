"""Grounding validator (AI-05): a reason may cite only what the stored evidence holds.

Two checks, both returning problem codes and never the offending value:

- parameters: each cited skill is held (or missing) as the code says, each number equals the one
  computed from the released input, and each flag agrees with the scorer's evidence;
- text: each cited label appears, no label of another known skill or language appears, and every
  number written comes from the parameters. Template text passes by construction; model phrasing
  (optional, off) must pass the same check or the template text is kept.
"""

from __future__ import annotations

import re
from typing import Any

from makanna_ai.explanations.reasons import LANGS, MAX_LISTED, Context, band, render
from makanna_ai.explanations.templates import BAND_LABELS, TEMPLATES

MIN_REASONS = 3
MAX_REASONS = 16
MAX_TEXT = 400
_DIGITS = re.compile(r"\d+(?:\.\d+)?")
_FORBIDDEN = re.compile(
    r"[<>{}\n\r\u200b-\u200f\u202a-\u202e\u2066-\u2069]|https?:|www\.", re.IGNORECASE
)
# Words of instructions or decisions: a reason states evidence and never asks or decides anything
# (OWASP LLM01/LLM08). Defence in depth for optional phrasing; no template uses them.
_DECISION_WORDS = re.compile(
    r"\b(ignore|instructions?|system|prompt|approved?|reject(ed)?|hire|hiring|shortlist|score)\b"
    r"|تجاهل|تعليمات|النظام|اعتمد|اعتماد|اعتُمد|ارفض|رفض|توظيف|درجة",
    re.IGNORECASE,
)
_WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)
_DIACRITICS = re.compile(r"[\u064b-\u065f\u0670\u0640]")  # harakat, superscript alef, tatweel


class _Words:
    @staticmethod
    def findall(text: str) -> list[str]:
        return _WORD_RE.findall(_DIACRITICS.sub("", text))


_WORDS = _Words()
# Function words a rephrasing may add; every other word must come from the code's templates or the
# cited labels, so a phrased reason can reorder and connect, never add a claim or an instruction.
CONNECTORS = {
    "ar": {
        "و",
        "في",
        "من",
        "مع",
        "كما",
        "إلى",
        "على",
        "هي",
        "هو",
        "هذه",
        "هذا",
        "لدى",
        "أيضًا",
        "أيضا",
        "فقط",
        "مثل",
        "عند",
    },
    "en": {
        "the",
        "a",
        "an",
        "and",
        "of",
        "in",
        "with",
        "also",
        "is",
        "are",
        "has",
        "have",
        "this",
        "for",
        "to",
        "as",
        "both",
    },
}
_AR_PREFIXES = ("و", "ف", "ب", "ل", "ال", "وال", "بال", "لل")
MAX_GROWTH = 2.0  # a phrased text may be at most twice the template's length (plus 40 characters)


def _codes(v: Any) -> list[str] | None:
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v) or len(v) > MAX_LISTED:
        return None
    return v


def _check_list(
    params: dict[str, Any], key: str, pool: set[str] | frozenset[str], expected_total: int
) -> list[str]:
    listed = _codes(params.get(key))
    more = params.get("more", 0)
    if listed is None or not isinstance(more, int) or isinstance(more, bool) or more < 0:
        return ["params"]
    if not set(listed) <= pool or len(set(listed)) != len(listed):
        return ["ungrounded"]
    if len(listed) + more != expected_total:
        return ["params"]
    return []


def check_params(
    reason: dict[str, Any], candidate: dict[str, Any], row: dict[str, Any], ctx: Context
) -> list[str]:
    code, p = reason.get("code"), reason.get("params")
    if code not in TEMPLATES or not isinstance(p, dict):
        return ["code"]
    held = set(candidate.get("skills") or [])
    ev = row["evidence"]
    if code == "REQUIRED_MATCHED":
        have = held & ctx.required
        if p.get("matched") != len(have) or p.get("total") != len(ctx.required):
            return ["params"]
        return (
            _check_list(p, "skills", have, len(have))
            if have
            else (["params"] if "skills" in p else [])
        )
    if code == "REQUIRED_GAPS":
        related = {str(r["skill"]) for r in ev["requiredRelated"]}
        gaps = ctx.required - held - related
        return _check_list(p, "skills", gaps, len(gaps)) if gaps else ["ungrounded"]
    if code == "REQUIRED_NO_GAPS":
        return [] if ctx.required <= held else ["ungrounded"]
    if code == "REQUIRED_RELATED":
        skill, via = p.get("skill"), p.get("via")
        if skill not in ctx.required or skill in held or via not in held:
            return ["ungrounded"]
        sim = ctx.similarity.get(str(skill), {}).get(str(via))
        return [] if sim is not None and sim >= ctx.related_threshold else ["ungrounded"]
    if code == "PREFERRED_MATCHED":
        have = held & ctx.preferred
        if p.get("matched") != len(have) or p.get("total") != len(ctx.preferred):
            return ["params"]
        return (
            _check_list(p, "skills", have, len(have))
            if have
            else (["params"] if "skills" in p else [])
        )
    if code in ("EXPERIENCE_MET", "EXPERIENCE_BELOW"):
        years = float(candidate.get("experienceYears") or 0)
        if not ctx.experience_min or p.get("min") != ctx.experience_min or p.get("years") != years:
            return ["params"]
        met = years >= ctx.experience_min
        return [] if met == (code == "EXPERIENCE_MET") else ["ungrounded"]
    if code in ("QUALIFICATION_MET", "QUALIFICATION_BELOW"):
        if ctx.qualification_rank is None:
            return ["ungrounded"]
        rank = candidate.get("qualificationRank")
        met = rank is not None and rank >= ctx.qualification_rank
        return [] if met == (code == "QUALIFICATION_MET") else ["ungrounded"]
    if code in ("LANGUAGES_MET", "LANGUAGES_BELOW"):
        langs = {str(x["code"]): int(x["rank"]) for x in (candidate.get("languages") or [])}
        unmet = {c for c, need in ctx.languages.items() if langs.get(c, -1) < need}
        if not ctx.languages:
            return ["ungrounded"]
        if code == "LANGUAGES_MET":
            return [] if not unmet else ["ungrounded"]
        listed = _codes(p.get("languages"))
        return (
            [] if listed and set(listed) == unmet and len(listed) == len(unmet) else ["ungrounded"]
        )
    if code in ("LOCATION_MET", "LOCATION_FLAG"):
        location = (row.get("filters") or {}).get("location")
        return [] if location is (code == "LOCATION_MET") else ["ungrounded"]
    if code == "SIMILARITY":
        return [] if p.get("band") == band(float(candidate["similarity"])) else ["ungrounded"]
    return ["code"]


def _cited(p: dict[str, Any]) -> tuple[set[str], set[str]]:
    skills = {str(x) for x in (p.get("skills") or [])}
    skills |= {str(p[k]) for k in ("skill", "via") if k in p}
    return skills, {str(x) for x in (p.get("languages") or [])}


def check_text(text: str, lang: str, reason: dict[str, Any], ctx: Context) -> list[str]:
    """Problems with one text of a reason (template or phrased)."""
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
        return ["text"]
    if _FORBIDDEN.search(text):
        return ["text"]
    p = reason["params"]
    template = render(reason["code"], p, ctx)
    if len(text) > MAX_GROWTH * len(template[lang]) + 40:
        return ["text: too long for its template"]
    skills, langs = _cited(p)
    vocabulary = set(CONNECTORS[lang])
    for variant in TEMPLATES[reason["code"]].values():
        vocabulary |= {w.lower() for w in _WORDS.findall(variant[lang])}
    vocabulary |= {w.lower() for b in BAND_LABELS.values() for w in _WORDS.findall(b[lang])}
    cited_labels = []
    for code in skills:
        cited_labels.append((ctx.skill_labels.get(code) or {}).get(lang) or code)
    for code in langs:
        cited_labels.append((ctx.language_labels.get(code) or {}).get(lang) or code)
    if any(label not in text for label in cited_labels):
        return ["text: cited item missing"]
    # The checks below read the text around the cited labels: a reference label may itself
    # contain such a word (for example «الاستقطاب والتوظيف»).
    rest = text
    for label in sorted(cited_labels, key=len, reverse=True):
        rest = rest.replace(label, " ")
    if _DECISION_WORDS.search(rest):
        return ["text: instruction or decision wording"]
    for word in _WORDS.findall(rest):
        w = word.lower()
        if w in vocabulary or (
            lang == "ar"
            and any(w.startswith(p) and w[len(p) :] in vocabulary for p in _AR_PREFIXES)
        ):
            continue
        return ["text: word not in the template or the evidence"]
    # A label of an uncited item in either language is refused (an English skill name in Arabic
    # text cites that skill just the same).
    for table, cited in ((ctx.skill_labels, skills), (ctx.language_labels, langs)):
        for code, names in table.items():
            if code in cited:
                continue
            for label in names.values():
                if label in text and not any(label in c for c in cited_labels):
                    return ["text: uncited item"]
    allowed = set(_DIGITS.findall(" ".join(template.values())))
    allowed |= set(_DIGITS.findall(" ".join(cited_labels)))
    if not set(_DIGITS.findall(text)) <= allowed:
        return ["text: number not in evidence"]
    return []


def validate(
    reasons: list[dict[str, Any]], candidate: dict[str, Any], row: dict[str, Any], ctx: Context
) -> list[str]:
    """Problems with the reasons of one result (empty when grounded)."""
    if not isinstance(reasons, list) or not MIN_REASONS <= len(reasons) <= MAX_REASONS:
        return ["reasons: count"]
    problems: list[str] = []
    for i, r in enumerate(reasons):
        found = check_params(r, candidate, row, ctx)
        if not found:
            text = r.get("text")
            if not isinstance(text, dict) or set(text) != set(LANGS):
                found = ["text"]
            else:
                for lang in LANGS:
                    found += check_text(text[lang], lang, r, ctx)
        problems += [f"reasons[{i}].{x}" for x in found]
    return problems
