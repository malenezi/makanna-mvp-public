"""Extraction worker process (see ``isolated.py``). Not an entry point for anything else."""

from __future__ import annotations

import json
import resource
import sys
import tempfile
from typing import Any, NoReturn

from makanna_ai.ingestion.ingest import extract
from makanna_ai.ingestion.model import MAX_BYTES, IngestionError, result_to_dict
from makanna_ai.ingestion.ocr import OcrConfig

_MB = 1024 * 1024


def _no_temp_files(*_: object, **__: object) -> NoReturn:
    raise IngestionError("TEMP_FILE_FORBIDDEN")


def _limit(memory_mb: int, cpu_s: int) -> None:
    resource.setrlimit(resource.RLIMIT_AS, (memory_mb * _MB, memory_mb * _MB))
    resource.setrlimit(resource.RLIMIT_CPU, (cpu_s, cpu_s))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))  # no file writes; pipes are unaffected
    for name in ("mkstemp", "mkdtemp", "NamedTemporaryFile", "TemporaryFile", "TemporaryDirectory"):
        setattr(tempfile, name, _no_temp_files)


def main(argv: list[str]) -> int:
    content_type, memory_mb, cpu_s = argv[1], int(argv[2]), int(argv[3])
    ocr = OcrConfig.from_args(argv[4:])
    _limit(memory_mb, cpu_s)
    out: dict[str, Any]
    try:
        data = sys.stdin.buffer.read(MAX_BYTES + 1)
        out = {"ok": result_to_dict(extract(data, content_type, ocr))}
    except IngestionError as e:
        out = {"error": e.code}
    except MemoryError:
        out = {"error": "RESOURCE_LIMIT"}
    except Exception:  # noqa: BLE001 - any parser failure is a refusal, never a crash with content
        out = {"error": "EXTRACTION_FAILED"}
    sys.stdout.write(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
