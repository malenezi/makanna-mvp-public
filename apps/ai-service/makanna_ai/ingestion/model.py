"""Ingestion results and errors (A01, T-05-04)."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal

# Limits mirror core's upload rules (5 MB, PDF or DOCX) and bound the work on hostile files.
MAX_BYTES = 5 * 1024 * 1024
MAX_PAGES = 30
MAX_ZIP_ENTRIES = 500
MAX_UNZIPPED_BYTES = 40 * 1024 * 1024
MAX_ZIP_RATIO = 100
MAX_TEXT_CHARS = 200_000  # the masking input limit
NORMALIZATION_VERSION = "ar-norm-v1"


class IngestionError(Exception):
    """A file refused or unreadable, with a stable code; never carries file content."""

    def __init__(self, code: str, provenance: dict[str, Any] | None = None) -> None:
        super().__init__(code)
        self.code = code
        # Set once the file was scanned: scanner, trust and engine, so a refusal records them too.
        self.provenance = provenance or {}


@dataclass(frozen=True)
class Segment:
    """Where a stretch of the normalized text came from (page or part), for evidence spans."""

    source: str  # "page:1", "body", "header", "footer"
    start: int
    end: int
    lang: Literal["ar", "en", "mixed", "none"]


@dataclass
class IngestionResult:
    # "unsupported_scanned": the document is (mostly) scanned images. OCR is a separate capability
    # that is not approved or built, so such a document is identified and not processed further.
    status: Literal["extracted", "unsupported_scanned"]
    format: Literal["pdf", "docx"]
    text: str  # normalized text (what later stages read)
    original: str  # extracted text before normalization (what evidence spans point into)
    offsets: list[int]  # offsets[i] = index in ``original`` of normalized character i
    segments: list[Segment]
    quality: dict[str, Any]
    provenance: dict[str, Any] = field(default_factory=dict)

    @property
    def folded(self) -> str:
        """Matching form of ``text`` (same length, same offsets)."""
        from makanna_ai.ingestion.normalize import fold

        return fold(self.text)

    def to_original(self, start: int, end: int) -> tuple[int, int]:
        """Maps a span of the normalized text back to the extracted text."""
        if not 0 <= start <= end <= len(self.text):
            raise ValueError("span outside the text")
        if start == end:
            pos = self.offsets[start] if start < len(self.offsets) else len(self.original)
            return pos, pos
        return self.offsets[start], self.offsets[end - 1] + 1


def result_to_dict(r: IngestionResult) -> dict[str, Any]:
    return asdict(r)


def result_from_dict(d: dict[str, Any]) -> IngestionResult:
    return IngestionResult(
        status=d["status"],
        format=d["format"],
        text=d["text"],
        original=d["original"],
        offsets=list(d["offsets"]),
        segments=[Segment(**s) for s in d["segments"]],
        quality=dict(d["quality"]),
        provenance=dict(d["provenance"]),
    )
