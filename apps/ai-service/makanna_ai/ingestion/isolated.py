"""Runs extraction in a separate, limited process (T-05-04 time and resource limits).

Parsing hostile documents is the riskiest step, so it runs in a fresh interpreter (``python -I``)
with a wall-clock timeout, an address-space limit, a CPU-time limit, no core dumps and no file
writes. The file goes in on stdin and the result comes back as JSON on stdout; the worker's stderr
(parser warnings may quote document text) is discarded and never logged.
"""

from __future__ import annotations

import json
import subprocess
import sys
import threading
from dataclasses import dataclass

from makanna_ai.ingestion.model import IngestionError, IngestionResult, result_from_dict
from makanna_ai.ingestion.ocr import OcrConfig

# Upper bounds for configuration: limits can be tightened, never removed.
MAX_TIMEOUT_S = 120.0
MAX_MEMORY_MB = 2048
MAX_CPU_S = 120
MAX_PARALLEL = 32
MAX_QUEUE_WAIT_S = 600.0


@dataclass(frozen=True)
class Limits:
    timeout_s: float = 30.0
    memory_mb: int = 1024
    cpu_s: int = 20
    # Under load (T-05-04 limits): at most ``max_parallel`` worker processes per service instance,
    # so memory stays bounded by max_parallel × memory_mb. A file that waits longer than
    # ``queue_wait_s`` for a slot is refused with ``INGEST_BUSY`` and retried by core later.
    max_parallel: int = 4
    queue_wait_s: float = 60.0

    def __post_init__(self) -> None:
        if not 0 < self.timeout_s <= MAX_TIMEOUT_S:
            raise ValueError("ingestion timeout out of range")
        if not 0 < self.memory_mb <= MAX_MEMORY_MB:
            raise ValueError("ingestion memory limit out of range")
        if not 0 < self.cpu_s <= MAX_CPU_S:
            raise ValueError("ingestion CPU limit out of range")
        if not 0 < self.max_parallel <= MAX_PARALLEL:
            raise ValueError("ingestion parallelism out of range")
        if not 0 < self.queue_wait_s <= MAX_QUEUE_WAIT_S:
            raise ValueError("ingestion queue wait out of range")


DEFAULT_LIMITS = Limits()

_slots: dict[int, threading.BoundedSemaphore] = {}
_slots_lock = threading.Lock()
_active = 0
_peak = 0


def _slot(n: int) -> threading.BoundedSemaphore:
    with _slots_lock:
        if n not in _slots:
            _slots[n] = threading.BoundedSemaphore(n)
        return _slots[n]


def active_workers() -> tuple[int, int]:
    """Worker processes running now and the peak since start (for load tests and metrics)."""
    with _slots_lock:
        return _active, _peak


def run_isolated(
    data: bytes, content_type: str, limits: Limits, ocr: OcrConfig | None = None
) -> IngestionResult:
    global _active, _peak  # noqa: PLW0603 - process-wide gauge
    slot = _slot(limits.max_parallel)
    if not slot.acquire(timeout=limits.queue_wait_s):
        raise IngestionError("INGEST_BUSY")
    with _slots_lock:
        _active += 1
        _peak = max(_peak, _active)
    try:
        return _run(data, content_type, limits, ocr or OcrConfig())
    finally:
        with _slots_lock:
            _active -= 1
        slot.release()


def _run(data: bytes, content_type: str, limits: Limits, ocr: OcrConfig) -> IngestionResult:
    cmd = [
        sys.executable,
        "-I",
        "-m",
        "makanna_ai.ingestion.worker",
        content_type,
        str(limits.memory_mb),
        str(limits.cpu_s),
        *ocr.to_args(),
    ]
    try:
        proc = subprocess.run(  # noqa: S603 - fixed argv, our own interpreter and module
            cmd,
            input=data,
            capture_output=True,
            timeout=limits.timeout_s,
            env={"LANG": "C.UTF-8"},
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise IngestionError("TIMEOUT") from None
    if proc.returncode != 0 or not proc.stdout:
        raise IngestionError("RESOURCE_LIMIT")
    try:
        payload = json.loads(proc.stdout)
    except ValueError:
        raise IngestionError("WORKER_FAILED") from None
    if "error" in payload:
        raise IngestionError(str(payload["error"]))
    return result_from_dict(payload["ok"])
