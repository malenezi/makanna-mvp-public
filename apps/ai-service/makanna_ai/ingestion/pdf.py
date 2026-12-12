"""PDF text extraction (A01) with pypdf, in memory, page by page."""

from __future__ import annotations

import io
import logging
from typing import Any

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from makanna_ai.ingestion.bidi import logical
from makanna_ai.ingestion.model import MAX_PAGES, IngestionError

# A page with fewer extracted characters than this but with images is treated as scanned.
SCANNED_PAGE_MAX_CHARS = 20
_ACTIVE_KEYS = ("/OpenAction", "/AA", "/AcroForm")
_ACTIVE_ACTIONS = ("/JavaScript", "/Launch", "/SubmitForm", "/ImportData", "/GoToE", "/GoToR")

logging.getLogger("pypdf").setLevel(logging.ERROR)  # its warnings can quote document bytes


def _has_images(page: Any) -> bool:
    try:
        resources = page.get("/Resources") or {}
        xobjects = resources.get("/XObject") or {}
        return any(x.get_object().get("/Subtype") == "/Image" for x in xobjects.values())
    except Exception:  # noqa: BLE001 - a broken resource dictionary is not an image
        return False


def check_parsed(reader: PdfReader) -> None:
    if reader.is_encrypted:
        raise IngestionError("ENCRYPTED")
    root = reader.trailer.get("/Root")
    root = root.get_object() if root is not None else {}
    for key in _ACTIVE_KEYS:
        if key in root:
            raise IngestionError("ACTIVE_CONTENT")
    names = root.get("/Names")
    if names is not None:
        names = names.get_object()
        if "/JavaScript" in names or "/EmbeddedFiles" in names:
            raise IngestionError("ACTIVE_CONTENT")
    for page in reader.pages[:MAX_PAGES]:
        if "/AA" in page:
            raise IngestionError("ACTIVE_CONTENT")
        for annot in page.get("/Annots") or []:
            action = (annot.get_object().get("/A") or {}).get("/S")
            if action in _ACTIVE_ACTIONS:
                raise IngestionError("ACTIVE_CONTENT")


def extract_pdf(data: bytes) -> tuple[list[tuple[str, str]], dict[str, Any]]:
    """Returns ``[(source, text)]`` per page in logical order, and page statistics."""
    try:
        reader = PdfReader(io.BytesIO(data), strict=False)
        check_parsed(reader)
        count = len(reader.pages)
    except IngestionError:
        raise
    except (PdfReadError, ValueError, KeyError, TypeError, AttributeError, RecursionError):
        raise IngestionError("CORRUPTED") from None
    except Exception:  # noqa: BLE001 - any parser failure on a hostile file is a refusal
        raise IngestionError("CORRUPTED") from None
    if count == 0:
        raise IngestionError("CORRUPTED")
    if count > MAX_PAGES:
        raise IngestionError("TOO_MANY_PAGES")
    parts: list[tuple[str, str]] = []
    scanned = 0
    scanned_pages: list[int] = []
    for i, page in enumerate(reader.pages, start=1):
        try:
            raw = page.extract_text() or ""
        except Exception:  # noqa: BLE001
            raise IngestionError("CORRUPTED") from None
        text = logical(raw)
        if len(text.strip()) < SCANNED_PAGE_MAX_CHARS and _has_images(page):
            scanned += 1
            scanned_pages.append(i)
        parts.append((f"page:{i}", text))
    return parts, {"pages": count, "scannedPages": scanned, "scannedPageList": scanned_pages}
