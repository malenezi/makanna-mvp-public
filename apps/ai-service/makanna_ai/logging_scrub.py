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
    """Masks identifiers in a log message. Fails closed: if masking fails the message is dropped."""
    from makanna_ai.masking import MaskingError, mask

    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    try:
        return mask(text).text
    except MaskingError:
        return "[log message withheld: masking failed]"


class PiiScrubFilter(logging.Filter):
    """Attach to every handler; rewrites the formatted message before output."""

    def filter(self, record: logging.LogRecord) -> bool:
        # Formatters such as uvicorn's access formatter read ``record.args`` by position, so the
        # arguments are scrubbed one by one and keep their shape; the format string is scrubbed
        # too. Without arguments the whole message is scrubbed.
        args = record.args
        if isinstance(args, tuple) and args:
            record.msg = scrub(str(record.msg))
            record.args = tuple(scrub(a) if isinstance(a, str) else a for a in args)
        elif isinstance(args, dict) and args:
            record.msg = scrub(str(record.msg))
            record.args = {k: scrub(v) if isinstance(v, str) else v for k, v in args.items()}
        else:
            record.msg = scrub(record.getMessage())
            record.args = None
        return True


def install(level: str = "info") -> None:
    """Puts the scrubber on every handler of the root and server loggers (call once at start-up).

    A filter on a handler sees records from every logger that reaches it; a filter on a logger
    would miss records from its children.
    """
    logging.basicConfig(level=level.upper())
    for name in ("", "uvicorn", "uvicorn.error", "uvicorn.access"):
        for handler in logging.getLogger(name).handlers:
            if not any(isinstance(f, PiiScrubFilter) for f in handler.filters):
                handler.addFilter(PiiScrubFilter())
