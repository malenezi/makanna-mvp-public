"""Temporary files for stages that need a path (OCR, later). Ingestion itself parses in memory and
writes nothing to disk. When a file is needed it lives in a private directory (0700, files 0600)
that is deleted on exit, also when the stage fails."""

from __future__ import annotations

import os
import shutil
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def private_workdir() -> Iterator[Path]:
    path = Path(tempfile.mkdtemp(prefix="mk-ingest-"))
    os.chmod(path, 0o700)
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


def write_private(directory: Path, name: str, data: bytes) -> Path:
    target = directory / Path(name).name  # never a path outside the directory
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(data)
    return target
