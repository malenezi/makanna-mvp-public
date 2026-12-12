"""Optional model phrasing of reason texts (ADR-012). Off by default.

A phraser rewrites one template text in one language. It must run through the model gateway
(A07), which masks input and enforces the spending cap; no phraser is configured while real model
calls are not approved. Whatever it returns passes the same text check as the template, and any
text that fails keeps the template wording, so an explanation never depends on a model answer.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from makanna_ai.explanations.grounding import check_text
from makanna_ai.explanations.reasons import LANGS, Context

Phraser = Callable[[str, str], str | None]  # (language, template text) -> phrased text or None


def apply_phrasing(
    reasons: list[dict[str, Any]], phraser: Phraser | None, ctx: Context
) -> tuple[list[dict[str, Any]], int]:
    """Returns the reasons and how many phrased texts were refused (kept as templates)."""
    if phraser is None:
        return reasons, 0
    refused = 0
    out: list[dict[str, Any]] = []
    for r in reasons:
        text = dict(r["text"])
        phrased_any = False
        for lang in LANGS:
            try:
                candidate = phraser(lang, text[lang])
            except Exception:  # noqa: BLE001 - a phraser failure keeps the template
                candidate = None
            if candidate is None:
                continue
            if check_text(candidate, lang, r, ctx):
                refused += 1
                continue
            text[lang] = candidate
            phrased_any = True
        out.append({**r, "text": text, "phrasing": "model" if phrased_any else "template"})
    return out, refused
