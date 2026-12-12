"""Ingestion A01 (T-05-04): files to text, safely, with provenance and an offset map."""

from makanna_ai.ingestion.config import allow_dev_scanner, build_limits, build_scanner
from makanna_ai.ingestion.ingest import INGESTION_VERSION, extract, ingest, masked_for_model
from makanna_ai.ingestion.isolated import DEFAULT_LIMITS, Limits
from makanna_ai.ingestion.model import IngestionError, IngestionResult, Segment
from makanna_ai.ingestion.scan import ClamdScanner, EicarOnlyScanner, Scanner

__all__ = [
    "DEFAULT_LIMITS",
    "INGESTION_VERSION",
    "Limits",
    "allow_dev_scanner",
    "build_limits",
    "build_scanner",
    "extract",
    "ClamdScanner",
    "EicarOnlyScanner",
    "IngestionError",
    "IngestionResult",
    "Scanner",
    "Segment",
    "ingest",
    "masked_for_model",
]
