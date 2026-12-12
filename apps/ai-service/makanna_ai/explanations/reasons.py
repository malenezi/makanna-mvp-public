"""Reason codes from a scored result (A06, ADR-012, C4.2, AI-05, AI-08).

Pure functions. Each reason is ``{code, params, text: {ar, en}, phrasing}``; the parameters cite
only skill and language codes from the match input, and the text is rendered from the templates.
Every result gets at least three reasons: required-skill coverage, either the required gaps or
"no gaps" (or the related skills that stood in for them), and profile closeness.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from makanna_ai.explanations.templates import (
    BAND_LABELS,
    LIST_SEPARATOR,
    SIMILARITY_BANDS,
    TEMPLATES,
)

LANGS = ("ar", "en")
MAX_LISTED = 6  # skills named in one reason; the rest are counted
MAX_RELATED = 3


@dataclass(frozen=True)
class Context:
    """What a reason may cite: the vacancy's asks and the labels core released."""

    required: frozenset[str]
    preferred: frozenset[str]
    experience_min: int | None
    qualification_rank: int | None
    languages: dict[str, int]  # code -> required rank
    similarity: dict[str, dict[str, float]]
    related_threshold: float
    skill_labels: dict[str, dict[str, str]] = field(default_factory=dict)
    language_labels: dict[str, dict[str, str]] = field(default_factory=dict)


def band(similarity: float) -> str:
    for floor, name in SIMILARITY_BANDS:
        if similarity >= floor:
            return name
    return "low"


def _label(labels: dict[str, dict[str, str]], code: str, lang: str) -> str:
    entry = labels.get(code) or {}
    return entry.get(lang) or entry.get("ar") or code


def _number(v: float | int) -> str:
    f = float(v)
    return str(int(f)) if f.is_integer() else f"{f:.1f}"


def _variant(code: str, n: int | None) -> str:
    variants = TEMPLATES[code]
    if n is None:
        return "plain"
    if "list" in variants:
        return "list" if n > 0 else "plain"
    return "one" if n == 1 else "two" if n == 2 else "many"


def render(code: str, params: dict[str, Any], ctx: Context) -> dict[str, str]:
    """Template text of one reason in both languages."""
    listed: list[str] | None = None
    list_key = None
    for key in ("skills", "languages"):
        if key in params:
            listed, list_key = list(params[key]), key
    variant = _variant(code, None if listed is None else len(listed) + int(params.get("more", 0)))
    out: dict[str, str] = {}
    for lang in LANGS:
        values: dict[str, str] = {}
        for k, v in params.items():
            if k in ("skills", "languages", "more"):
                continue
            if k in ("skill", "via"):
                values[k] = _label(ctx.skill_labels, str(v), lang)
            elif k == "band":
                values[k] = BAND_LABELS[str(v)][lang]
            else:
                values[k] = _number(v)
        if listed is not None:
            labels = ctx.skill_labels if list_key == "skills" else ctx.language_labels
            names = [_label(labels, c, lang) for c in listed]
            if params.get("more"):
                names.append(f"+{int(params['more'])}")
            values[str(list_key)] = LIST_SEPARATOR[lang].join(names)
        out[lang] = TEMPLATES[code][variant][lang].format(**values)
    return out


def _reason(code: str, params: dict[str, Any], ctx: Context) -> dict[str, Any]:
    return {
        "code": code,
        "params": params,
        "text": render(code, params, ctx),
        "phrasing": "template",
    }


def _listed(codes: list[str]) -> tuple[list[str], int]:
    ordered = sorted(codes)
    return ordered[:MAX_LISTED], max(0, len(ordered) - MAX_LISTED)


def build_reasons(
    candidate: dict[str, Any], row: dict[str, Any], ctx: Context
) -> list[dict[str, Any]]:
    """Reasons for one scored candidate, most significant first."""
    ev = row["evidence"]
    reasons: list[dict[str, Any]] = []

    matched = list(ev["requiredMatched"])
    shown, more = _listed(matched)
    params: dict[str, Any] = {"matched": len(matched), "total": len(ctx.required)}
    if matched:
        params |= {"skills": shown, "more": more}
    reasons.append(_reason("REQUIRED_MATCHED", params, ctx))

    missing = list(ev["requiredMissing"])
    related = list(ev["requiredRelated"])
    if missing:
        shown, more = _listed(missing)
        reasons.append(_reason("REQUIRED_GAPS", {"skills": shown, "more": more}, ctx))
    elif not related:
        reasons.append(_reason("REQUIRED_NO_GAPS", {}, ctx))
    for r in sorted(related, key=lambda x: (-float(x["similarity"]), str(x["skill"])))[
        :MAX_RELATED
    ]:
        reasons.append(_reason("REQUIRED_RELATED", {"skill": r["skill"], "via": r["via"]}, ctx))

    if ctx.experience_min:
        years = float(candidate.get("experienceYears") or 0)
        code = "EXPERIENCE_MET" if years >= ctx.experience_min else "EXPERIENCE_BELOW"
        reasons.append(_reason(code, {"years": years, "min": ctx.experience_min}, ctx))

    if "qualificationMet" in ev:
        reasons.append(
            _reason(
                "QUALIFICATION_MET" if ev["qualificationMet"] else "QUALIFICATION_BELOW", {}, ctx
            )
        )

    if "languagesUnmet" in ev:
        unmet = sorted(ev["languagesUnmet"])
        if unmet:
            reasons.append(_reason("LANGUAGES_BELOW", {"languages": unmet}, ctx))
        else:
            reasons.append(_reason("LANGUAGES_MET", {}, ctx))

    location = (row.get("filters") or {}).get("location")
    if location is True:
        reasons.append(_reason("LOCATION_MET", {}, ctx))
    elif location is False:
        reasons.append(_reason("LOCATION_FLAG", {}, ctx))

    if ctx.preferred:
        pm = list(ev["preferredMatched"])
        shown, more = _listed(pm)
        params = {"matched": len(pm), "total": len(ctx.preferred)}
        if pm:
            params |= {"skills": shown, "more": more}
        reasons.append(_reason("PREFERRED_MATCHED", params, ctx))

    reasons.append(_reason("SIMILARITY", {"band": band(float(candidate["similarity"]))}, ctx))
    return reasons
