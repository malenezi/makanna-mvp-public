"""PII masking A02 (T-05-03, ADR-020): typed placeholders before any text reaches a model."""

from makanna_ai.masking.detectors import (
    MASKING_VERSION,
    MAX_INPUT_CHARS,
    EntityType,
    MaskingError,
    MaskResult,
    detect,
    mask,
    verify,
)
from makanna_ai.masking.fingerprints import KnownFingerprints, fingerprint

__all__ = [
    "MASKING_VERSION",
    "MAX_INPUT_CHARS",
    "EntityType",
    "KnownFingerprints",
    "MaskResult",
    "MaskingError",
    "detect",
    "fingerprint",
    "mask",
    "verify",
]
