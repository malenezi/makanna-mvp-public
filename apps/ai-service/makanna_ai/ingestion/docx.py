"""DOCX text extraction (A01) from the package XML, in memory, with no DTDs or entities allowed."""

from __future__ import annotations

import zipfile
from typing import Any
from xml.etree import ElementTree

from makanna_ai.ingestion.model import IngestionError
from makanna_ai.ingestion.validate import open_docx

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def _parse(xml: bytes) -> ElementTree.Element:
    upper = xml.upper()
    if b"<!DOCTYPE" in upper or b"<!ENTITY" in upper:
        raise IngestionError("ACTIVE_CONTENT")  # entity expansion and external DTDs are refused
    try:
        return ElementTree.fromstring(xml)  # noqa: S314 - DTDs refused above; expat has no XXE
    except ElementTree.ParseError:
        raise IngestionError("CORRUPTED") from None


def _text(root: ElementTree.Element) -> str:
    lines: list[str] = []
    for para in root.iter(f"{W}p"):
        buf: list[str] = []
        for node in para.iter():
            if node.tag == f"{W}t" and node.text:
                buf.append(node.text)
            elif node.tag == f"{W}tab":
                buf.append("\t")
            elif node.tag in (f"{W}br", f"{W}cr"):
                buf.append("\n")
        lines.append("".join(buf))
    return "\n".join(lines)


def _parts(z: zipfile.ZipFile) -> list[tuple[str, str]]:
    names = z.namelist()
    order = ["word/document.xml"]
    order += sorted(n for n in names if n.startswith("word/header") and n.endswith(".xml"))
    order += sorted(n for n in names if n.startswith("word/footer") and n.endswith(".xml"))
    for n in ("word/footnotes.xml", "word/endnotes.xml"):
        if n in names:
            order.append(n)
    return [
        (
            "body"
            if n == "word/document.xml"
            else n.removeprefix("word/").removesuffix(".xml").rstrip("0123456789"),
            n,
        )
        for n in order
    ]


def extract_docx(data: bytes) -> tuple[list[tuple[str, str]], dict[str, Any]]:
    z = open_docx(data)
    out: list[tuple[str, str]] = []
    try:
        for source, name in _parts(z):
            out.append((source, _text(_parse(z.read(name)))))
    except IngestionError:
        raise
    except (zipfile.BadZipFile, KeyError, RuntimeError, ValueError, EOFError):
        raise IngestionError("CORRUPTED") from None
    has_images = any(n.startswith("word/media/") for n in z.namelist())
    return out, {"parts": len(out), "hasImages": has_images}
