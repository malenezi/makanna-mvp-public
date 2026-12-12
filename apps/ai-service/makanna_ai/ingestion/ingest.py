"""Ingestion pipeline (A01, T-05-04): scan, check, extract, normalize, measure.

Order matters: the scanner sees the bytes before any parser; type, size, encryption and active
content are checked before extraction; everything happens in memory. The result holds text for
later stages and is never sent to a model as is: ``masked_for_model`` puts it through the masking
controls (A02), and the gateway (A07) checks it again.
"""

from __future__ import annotations

import hashlib
from collections.abc import Iterable
from datetime import UTC, datetime
from importlib.metadata import version

from makanna_ai.ingestion.docx import extract_docx
from makanna_ai.ingestion.isolated import DEFAULT_LIMITS, Limits, run_isolated
from makanna_ai.ingestion.model import (
    MAX_BYTES,
    MAX_TEXT_CHARS,
    NORMALIZATION_VERSION,
    IngestionError,
    IngestionResult,
    Segment,
)
from makanna_ai.ingestion.normalize import language, normalize
from makanna_ai.ingestion.ocr import (
    LANGUAGES,
    OCR_VERSION,
    OcrConfig,
    OcrUnavailableError,
    ocr_pages,
)
from makanna_ai.ingestion.ocr import check as check_ocr
from makanna_ai.ingestion.pdf import extract_pdf
from makanna_ai.ingestion.scan import Scanner, ScanUnavailableError
from makanna_ai.ingestion.validate import check_pdf, sniff
from makanna_ai.masking import EntityType, KnownFingerprints, MaskResult, mask
from makanna_ai.masking.detectors import Recognizer

INGESTION_VERSION = "a01-v1"
MIN_TEXT_CHARS = 30


def ingest(
    data: bytes,
    content_type: str,
    scanner: Scanner,
    *,
    limits: Limits | None = DEFAULT_LIMITS,
    allow_dev_scanner: bool = False,
    ocr: OcrConfig | None = None,
) -> IngestionResult:
    """Scans, then extracts in a limited worker process.

    The malware scan is mandatory and comes first. The scanner's trust is assessed before each scan:
    anything but ``production`` (ClamAV with fresh official signatures) is refused unless
    ``allow_dev_scanner`` is set, which only local development and tests do; the result then
    keeps its trust (``test-signatures`` or ``development-only``) and is never a production scan.
    A scanner that cannot report its state or give a verdict refuses the file
    (``SCAN_UNAVAILABLE``).
    ``limits=None`` extracts in this process and exists for unit tests of the parsers only.
    """
    if not data:
        raise IngestionError("EMPTY")
    if len(data) > MAX_BYTES:
        raise IngestionError("TOO_LARGE")
    try:
        status = scanner.status()
    except ScanUnavailableError:
        raise IngestionError("SCAN_UNAVAILABLE") from None
    if status.trust != "production" and not allow_dev_scanner:
        raise IngestionError("SCANNER_NOT_APPROVED")
    try:
        verdict = scanner.scan(data)
    except ScanUnavailableError:
        raise IngestionError("SCAN_UNAVAILABLE") from None
    scan_provenance: dict[str, str] = {
        "scanner": scanner.name,
        "scanVerdict": verdict,
        "scanTrust": status.trust,
        "scannerEngine": status.engine,
    }
    if status.signatures_version:
        scan_provenance["signaturesVersion"] = status.signatures_version
    if status.signatures_date:
        scan_provenance["signaturesDate"] = status.signatures_date
    if verdict != "clean":
        raise IngestionError("INFECTED", scan_provenance)
    try:
        result = (
            extract(data, content_type, ocr)
            if limits is None
            else run_isolated(data, content_type, limits, ocr)
        )
    except IngestionError as e:
        raise IngestionError(e.code, scan_provenance) from None
    result.provenance.update(
        {
            **scan_provenance,
            "isolation": (
                "in-process"
                if limits is None
                else f"worker;timeout={limits.timeout_s}s;memory={limits.memory_mb}MB;"
                f"cpu={limits.cpu_s}s"
            ),
        }
    )
    return result


def extract(data: bytes, content_type: str, ocr: OcrConfig | None = None) -> IngestionResult:
    """Validation and extraction only; the caller has already scanned the bytes.

    A PDF that is mostly scanned images is read with OCR when ``ocr`` is enabled (D-16); otherwise,
    or when OCR is unavailable or not confident enough, it stays ``unsupported_scanned`` and no
    text is guessed from the images.
    """
    ocr = ocr or OcrConfig()
    fmt = sniff(data, content_type)
    scanned_list: list[int] = []
    if fmt == "pdf":
        check_pdf(data)
        parts, stats = extract_pdf(data)
        scanned_list = list(stats.pop("scannedPageList", []))
        extractor = f"pypdf-{version('pypdf')}"
    else:
        parts, stats = extract_docx(data)
        extractor = "ooxml-stdlib-v0"

    original, sources = _join(parts)
    if len(original) > MAX_TEXT_CHARS:
        raise IngestionError("TEXT_TOO_LONG")
    text, offsets = normalize(original)
    letters = sum(c.isalpha() for c in text)
    scanned = bool(
        fmt == "pdf"
        and stats["scannedPages"]
        and (stats["scannedPages"] * 2 >= stats["pages"] or letters < MIN_TEXT_CHARS)
    )
    ocr_quality: dict[str, object] = {"ocr": "not_available" if not ocr.enabled else "not_needed"}
    ocr_provenance: dict[str, str] = {}
    if scanned and ocr.enabled:
        ocr_quality["ocr"] = "unavailable"
        try:
            engine = check_ocr(ocr)
            pages = ocr_pages(data, scanned_list[: ocr.max_pages], ocr)
        except OcrUnavailableError:
            pages = []
        if pages:
            words = sum(p.words for p in pages)
            confidence = round(sum(p.confidence * p.words for p in pages) / max(words, 1), 1)
            ocr_quality.update(
                {
                    "ocr": "low_confidence",
                    "ocrPages": len(pages),
                    "ocrPagesSkipped": len(scanned_list) - len(pages),
                    "ocrConfidence": confidence,
                    "ocrLowConfidencePages": sum(p.confidence < ocr.min_confidence for p in pages),
                }
            )
            ocr_provenance = {"ocr": f"{OCR_VERSION};{engine};{LANGUAGES};dpi=300"}
            if confidence >= ocr.min_confidence:
                by_page = {p.page: p for p in pages if p.confidence >= ocr.min_confidence}
                parts = [
                    (f"ocr:page:{n}", by_page[n].text) if n in by_page else (src, part)
                    for n, (src, part) in enumerate(parts, start=1)
                ]
                original, sources = _join(parts)
                if len(original) > MAX_TEXT_CHARS:
                    raise IngestionError("TEXT_TOO_LONG")
                text, offsets = normalize(original)
                letters = sum(c.isalpha() for c in text)
                if letters >= MIN_TEXT_CHARS:
                    scanned = False
                    ocr_quality["ocr"] = "applied"
                    extractor = f"{extractor}+{engine}"
    segments = _segments(text, offsets, sources)
    if not scanned and letters < MIN_TEXT_CHARS:
        raise IngestionError("NO_TEXT")

    quality = {
        **stats,
        "chars": len(text),
        "letters": letters,
        "arabicShare": round(sum("\u0600" <= c <= "\u06ff" for c in text) / max(letters, 1), 3),
        "replacementChars": text.count("\ufffd"),
        "languages": sorted({s.lang for s in segments if s.lang != "none"}),
        # "applied": scanned pages read with OCR (sources ocr:page:N); "low_confidence" or
        # "unavailable": nothing guessed from the images; "not_available": OCR not configured.
        **ocr_quality,
    }
    provenance = {
        **ocr_provenance,
        "inputSha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "format": fmt,
        "extractor": extractor,
        "normalization": NORMALIZATION_VERSION,
        "ingestion": INGESTION_VERSION,
        "ingestedAt": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    return IngestionResult(
        status="unsupported_scanned" if scanned else "extracted",
        format=fmt,
        text=text,
        original=original,
        offsets=offsets,
        segments=segments,
        quality=quality,
        provenance=provenance,
    )


def _join(parts: list[tuple[str, str]]) -> tuple[str, list[tuple[str, int, int]]]:
    chunks: list[str] = []
    sources: list[tuple[str, int, int]] = []
    pos = 0
    for source, text in parts:
        if chunks:
            chunks.append("\n\n")
            pos += 2
        chunks.append(text)
        sources.append((source, pos, pos + len(text)))
        pos += len(text)
    return "".join(chunks), sources


def _segments(text: str, offsets: list[int], sources: list[tuple[str, int, int]]) -> list[Segment]:
    out: list[Segment] = []
    for source, o_start, o_end in sources:
        idx = [i for i, o in enumerate(offsets) if o_start <= o < o_end]
        if not idx:
            continue
        start, end = idx[0], idx[-1] + 1
        lang = language(text[start:end])
        out.append(Segment(source, start, end, lang))  # type: ignore[arg-type]
    return out


def masked_for_model(
    result: IngestionResult,
    known: Iterable[tuple[EntityType, str]] = (),
    fingerprints: KnownFingerprints | None = None,
    recognizer: Recognizer | None = None,
) -> MaskResult:
    """The only form in which extracted text may go towards a model (through the gateway)."""
    if result.status != "extracted":
        raise IngestionError("NOT_EXTRACTED")
    return mask(result.text, known, fingerprints, recognizer)
