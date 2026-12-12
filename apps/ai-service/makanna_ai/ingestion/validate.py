"""File checks before parsing (A01): size, real type, encryption, active content, archive limits."""

from __future__ import annotations

import io
import re
import zipfile
from typing import Literal

from makanna_ai.ingestion.model import (
    MAX_BYTES,
    MAX_UNZIPPED_BYTES,
    MAX_ZIP_ENTRIES,
    MAX_ZIP_RATIO,
    IngestionError,
)

Format = Literal["pdf", "docx"]
CONTENT_TYPES: dict[str, Format] = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}
# PDF features a CV never needs and that carry code or hidden payloads.
_PDF_ACTIVE = re.compile(rb"/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|OpenAction|AA)\b")


def sniff(data: bytes, declared: str) -> Format:
    if not data:
        raise IngestionError("EMPTY")
    if len(data) > MAX_BYTES:
        raise IngestionError("TOO_LARGE")
    expected = CONTENT_TYPES.get(declared)
    if expected is None:
        raise IngestionError("UNSUPPORTED_TYPE")
    if data.startswith(b"%PDF-"):
        actual: Format = "pdf"
    elif data.startswith(b"PK\x03\x04"):
        actual = "docx"
    else:
        raise IngestionError("TYPE_MISMATCH")
    if actual != expected:
        raise IngestionError("TYPE_MISMATCH")
    return actual


_NAME_ESCAPE = re.compile(rb"#([0-9A-Fa-f]{2})")


def check_pdf(data: bytes) -> None:
    """Raw scan of the file, with ``#xx`` name escapes decoded (``/J#61vaScript``). Objects hidden
    in compressed streams are checked again on the parsed document (``pdf.check_parsed``)."""
    plain = _NAME_ESCAPE.sub(lambda m: bytes([int(m.group(1), 16)]), data)
    if b"/Encrypt" in plain:
        raise IngestionError("ENCRYPTED")
    if _PDF_ACTIVE.search(plain):
        raise IngestionError("ACTIVE_CONTENT")


def open_docx(data: bytes) -> zipfile.ZipFile:
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        infos = z.infolist()
    except (zipfile.BadZipFile, ValueError, EOFError):
        raise IngestionError("CORRUPTED") from None
    if len(infos) > MAX_ZIP_ENTRIES:
        raise IngestionError("ARCHIVE_LIMITS")
    total = 0
    for info in infos:
        if info.flag_bits & 0x1:
            raise IngestionError("ENCRYPTED")
        total += info.file_size
        if info.compress_size and info.file_size / info.compress_size > MAX_ZIP_RATIO:
            raise IngestionError("ARCHIVE_LIMITS")
        name = info.filename.lower()
        if name.endswith("vbaproject.bin") or name.endswith(".bin") and "activex" in name:
            raise IngestionError("MACROS")
        if name.startswith("/") or ".." in name.split("/"):
            raise IngestionError("CORRUPTED")
    if total > MAX_UNZIPPED_BYTES:
        raise IngestionError("ARCHIVE_LIMITS")
    names = {i.filename for i in infos}
    if "[Content_Types].xml" not in names or "word/document.xml" not in names:
        raise IngestionError("TYPE_MISMATCH")
    return z
