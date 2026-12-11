"""T-11-02: PII scrubber for Python logs, mirroring apps/core-api/src/common/pii-scrubber.ts."""

from __future__ import annotations

import logging
import re

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.IGNORECASE), "[email]"),
    (re.compile(r"\bSA\d{2}[0-9A-Z]{20}\b", re.IGNORECASE), "[iban]"),
    (re.compile(r"(?:\+?966|00966|0)?5\d{8}\b"), "[phone]"),
    (re.compile(r"\b[12]\d{9}\b"), "[national-id]"),
]


def scrub(text: str) -> str:
    for pattern, mask in _PATTERNS:
        text = pattern.sub(mask, text)
    return text


class PiiScrubFilter(logging.Filter):
    """Attach to every handler; rewrites the formatted message before output."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = scrub(record.getMessage())
        record.args = None
        return True
