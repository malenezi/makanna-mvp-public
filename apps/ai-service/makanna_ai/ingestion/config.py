"""Builds the scanner and limits from settings (T-05-04)."""

from __future__ import annotations

import shutil

from makanna_ai.ingestion.isolated import Limits
from makanna_ai.ingestion.ocr import OcrConfig
from makanna_ai.ingestion.ocr import check as check_ocr
from makanna_ai.ingestion.scan import ClamdScanner, EicarOnlyScanner, Scanner
from makanna_ai.settings import DEV_ENVIRONMENTS, Settings


def build_scanner(settings: Settings) -> Scanner:
    settings.check()
    if settings.scanner == "eicar-only-dev" and settings.environment in DEV_ENVIRONMENTS:
        return EicarOnlyScanner()
    # Without a host the connection fails and every file is refused (fail closed).
    return ClamdScanner(
        host=settings.clamd_host,
        port=settings.clamd_port,
        timeout=settings.clamd_timeout_s,
        max_signature_age_hours=settings.clamd_max_signature_age_hours,
    )


def allow_dev_scanner(settings: Settings) -> bool:
    """Whether a scan that is not production-trusted may proceed (development and tests only)."""
    if settings.environment not in DEV_ENVIRONMENTS:
        return False
    return settings.scanner == "eicar-only-dev" or settings.allow_test_signatures


def build_limits(settings: Settings) -> Limits:
    return Limits(
        timeout_s=settings.ingest_timeout_s,
        memory_mb=settings.ingest_memory_mb,
        cpu_s=settings.ingest_cpu_s,
        max_parallel=settings.ingest_max_parallel,
        queue_wait_s=settings.ingest_queue_wait_s,
    )


def build_ocr(settings: Settings) -> OcrConfig:
    """OCR as configured. With ``tesseract`` the binary and the pinned language data are checked
    now: the service does not start with a broken OCR engine rather than skip scanned CVs silently.
    """
    settings.check()
    if settings.ocr_backend == "none":
        return OcrConfig()
    binary = shutil.which("tesseract") or "tesseract"
    config = OcrConfig(
        enabled=True,
        tessdata_dir=settings.ocr_tessdata_dir,
        max_pages=settings.ocr_max_pages,
        min_confidence=settings.ocr_min_confidence,
        binary=binary,
    )
    check_ocr(config)
    return config
