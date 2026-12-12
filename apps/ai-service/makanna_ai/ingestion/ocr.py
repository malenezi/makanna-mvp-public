"""Arabic and English OCR of scanned PDF pages (T-05-04, D-16).

Runs inside the limited extraction worker (``worker.py``), so the same wall-clock, memory and CPU
limits, no-file-write rule and parallelism cap apply. PDFium (``pypdfium2``) renders each scanned
page to a grey image in memory; the Tesseract 5 binary reads it on stdin and writes TSV on stdout
(``-l ara+eng``, one thread). Nothing touches the disk and nothing goes over the network.

The language data is pinned: its SHA-256 must match ``TESSDATA_SHA256`` before any page is read,
otherwise OCR is unavailable and the document stays ``unsupported_scanned`` (fail closed). A page
whose mean word confidence is below the configured minimum gives no text either: a misread CV must
not feed extraction or masking as if it were reliable. OCR text is marked with its source
(``ocr:page:N``) and confidence so later stages and reviewers can tell it apart.
"""

from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

OCR_VERSION = "tesseract-ocr-v1"
LANGUAGES = "ara+eng"
DPI = 300
# Debian/Ubuntu tesseract-ocr-ara and tesseract-ocr-eng 1:4.1.0-2 (tessdata_fast, Apache-2.0).
TESSDATA_SHA256 = {
    "ara": "e3206d3dc87fd50c24a0fb9f01838615911d25168f4e64415244b67d2bb3e729",
    "eng": "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
}
DEFAULT_TESSDATA = "/usr/share/tesseract-ocr/5/tessdata"
# Bounds for configuration: tightened, never removed.
MAX_OCR_PAGES = 10
MIN_CONFIDENCE_FLOOR = 50.0
_PAGE_TIMEOUT_S = 20.0


class OcrUnavailableError(Exception):
    """The binary or its pinned language data is missing or altered."""


@dataclass(frozen=True)
class OcrConfig:
    enabled: bool = False
    tessdata_dir: str = DEFAULT_TESSDATA
    max_pages: int = 5
    min_confidence: float = 70.0
    binary: str = "tesseract"

    def __post_init__(self) -> None:
        if not 0 < self.max_pages <= MAX_OCR_PAGES:
            raise ValueError("OCR page limit out of range")
        if not MIN_CONFIDENCE_FLOOR <= self.min_confidence <= 100:
            raise ValueError("OCR minimum confidence out of range")

    def to_args(self) -> list[str]:
        if not self.enabled:
            return ["-"]
        return [self.tessdata_dir, str(self.max_pages), str(self.min_confidence), self.binary]

    @staticmethod
    def from_args(args: list[str]) -> OcrConfig:
        if not args or args == ["-"]:
            return OcrConfig()
        return OcrConfig(True, args[0], int(args[1]), float(args[2]), args[3])


@dataclass(frozen=True)
class OcrPage:
    page: int  # 1-based
    text: str
    confidence: float  # mean word confidence, 0-100
    words: int


def check(config: OcrConfig) -> str:
    """Verifies the binary and the pinned language data; returns the engine version string."""
    binary = shutil.which(config.binary)
    if binary is None:
        raise OcrUnavailableError("binary")
    for lang, digest in TESSDATA_SHA256.items():
        path = Path(config.tessdata_dir) / f"{lang}.traineddata"
        try:
            actual = hashlib.sha256(path.read_bytes()).hexdigest()
        except OSError:
            raise OcrUnavailableError("tessdata") from None
        if actual != digest:
            raise OcrUnavailableError("tessdata")
    try:
        out = subprocess.run(  # noqa: S603 - resolved binary, fixed argv
            [binary, "--version"], capture_output=True, timeout=10, check=False, env=_env()
        )
    except (OSError, subprocess.TimeoutExpired):
        raise OcrUnavailableError("binary") from None
    first = (out.stdout or out.stderr).decode("utf-8", "replace").splitlines()
    if out.returncode != 0 or not first or not first[0].startswith("tesseract "):
        raise OcrUnavailableError("binary")
    return first[0].strip().replace(" ", "-")


def _env() -> dict[str, str]:
    return {"OMP_THREAD_LIMIT": "1", "LANG": "C.UTF-8", "PATH": os.environ.get("PATH", "")}


def _render(data: bytes, pages: list[int]) -> list[tuple[int, bytes]]:
    import numpy as np
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(data)
    try:
        out: list[tuple[int, bytes]] = []
        for n in pages:
            bitmap = pdf[n - 1].render(scale=DPI / 72, grayscale=True)
            arr = bitmap.to_numpy()
            if arr.ndim == 3:
                arr = arr[:, :, 0]
            h, w = arr.shape
            pgm = f"P5\n{w} {h}\n255\n".encode() + np.ascontiguousarray(arr, np.uint8).tobytes()
            out.append((n, pgm))
        return out
    finally:
        pdf.close()


def _parse_tsv(tsv: str) -> tuple[str, float, int]:
    """Lines in reading order (Tesseract gives Arabic words in logical order), the mean word
    confidence and the word count."""
    lines: dict[tuple[int, int, int], list[str]] = {}
    confs: list[float] = []
    for row in tsv.splitlines()[1:]:
        f = row.split("\t")
        if len(f) < 12 or f[0] != "5" or not f[11].strip():
            continue
        try:
            conf = float(f[10])
            key = (int(f[2]), int(f[3]), int(f[4]))
        except ValueError:
            continue
        if conf < 0:
            continue
        lines.setdefault(key, []).append(f[11].strip())
        confs.append(conf)
    text = "\n".join(" ".join(words) for words in lines.values())
    return text, (sum(confs) / len(confs) if confs else 0.0), len(confs)


def ocr_pages(data: bytes, pages: list[int], config: OcrConfig) -> list[OcrPage]:
    """OCR of the given 1-based pages. Raises :class:`OcrUnavailableError` if the engine fails."""
    binary = shutil.which(config.binary)
    if binary is None:
        raise OcrUnavailableError("binary")
    out: list[OcrPage] = []
    for n, image in _render(data, pages):
        try:
            proc = subprocess.run(  # noqa: S603 - resolved binary, fixed argv, image on stdin
                [
                    binary,
                    "stdin",
                    "stdout",
                    "--tessdata-dir",
                    config.tessdata_dir,
                    "-l",
                    LANGUAGES,
                    "--psm",
                    "3",
                    "--dpi",
                    str(DPI),
                    "tsv",
                ],
                input=image,
                capture_output=True,
                timeout=_PAGE_TIMEOUT_S,
                check=False,
                env=_env(),
            )
        except (OSError, subprocess.TimeoutExpired):
            raise OcrUnavailableError("engine") from None
        if proc.returncode != 0:
            raise OcrUnavailableError("engine")
        text, conf, words = _parse_tsv(proc.stdout.decode("utf-8", "replace"))
        out.append(OcrPage(n, text, round(conf, 1), words))
    return out
