"""Keyed fingerprints of a person's own identifiers (T-06-02; doc 04 §8: identifiers are never
joined into AI payloads).

Core does not send the person's name or email to the AI service. It sends, per job, a fresh random
key and the HMAC-SHA256 of each normalized identifier, with its word count. The masking step slides
a window of that many words over the text, fingerprints each window with the same key and masks the
windows that match. The service therefore finds where the person's identifiers appear in the CV
without ever holding them; an identifier that is not in the text stays unknown to it.

Normalization (shared with ``apps/core-api/src/modules/candidates/domain/cv-processing.ts``; both
test suites check one vector): Unicode NFKC, lower case, words split on white space and joined by
one space. In the text, a word is a run of characters other than white space and the separators
below, with trailing full stops removed.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import unicodedata
from collections.abc import Iterable, Iterator
from dataclasses import dataclass

_WORD = re.compile(r"[^\s:،,؛;()\[\]{}<>«»\"'!?|/]+")
MAX_WORDS = 8


def normalize_identifier(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).lower().split())


def fingerprint(key: bytes, value: str) -> str:
    return hmac.new(key, normalize_identifier(value).encode(), hashlib.sha256).hexdigest()


# Name particles that are not identifying on their own (D-23); shared with core's NAME_PARTICLES.
NAME_PARTICLES = frozenset(
    {"bin", "bint", "ibn", "abu", "abd", "abdul", "بن", "بنت", "ابن", "أبو", "ابو", "آل", "عبد"}
)


def name_parts(value: str) -> list[str]:
    """Parts of a full name that get their own fingerprint (D-23): each distinct word with at least
    three letters that is not a particle, when the name has more than one word. Shared rule with
    core's ``nameParts``; both test suites check one vector."""
    words = normalize_identifier(value).split()
    if len(words) < 2:
        return []
    out: list[str] = []
    for w in words:
        letters = sum(1 for c in w if unicodedata.category(c).startswith("L"))
        if letters >= 3 and w not in NAME_PARTICLES and w not in out:
            out.append(w)
    return out


@dataclass(frozen=True)
class KnownFingerprints:
    """``items`` holds (entity type value, word count, hex digest). Never holds identifiers."""

    key: bytes
    items: tuple[tuple[str, int, str], ...]


def find(text: str, fps: KnownFingerprints | None) -> Iterator[tuple[int, int, str]]:
    """Spans (start, end, entity type value) of the text whose words match a fingerprint."""
    if fps is None or not fps.items:
        return
    words: list[tuple[int, int, str]] = []
    for m in _WORD.finditer(text):
        start, end = m.span()
        while end > start and text[end - 1] == ".":
            end -= 1
        if end > start:
            words.append((start, end, unicodedata.normalize("NFKC", text[start:end]).lower()))
    wanted: dict[int, dict[str, str]] = {}
    for kind, count, digest in fps.items:
        if 1 <= count <= MAX_WORDS:
            wanted.setdefault(count, {})[digest] = kind
    for count, digests in wanted.items():
        for i in range(len(words) - count + 1):
            window = words[i : i + count]
            joined = " ".join(w[2] for w in window)
            got = hmac.new(fps.key, joined.encode(), hashlib.sha256).hexdigest()
            found = digests.get(got)
            if found is not None:
                yield window[0][0], window[-1][1], found


def from_wire(key_b64: str, items: Iterable[dict[str, object]]) -> KnownFingerprints:
    """Parses core's ``fingerprints`` object; raises ValueError on anything malformed."""
    key = base64.b64decode(key_b64, validate=True)
    if len(key) < 16:
        raise ValueError("fingerprint key too short")
    out: list[tuple[str, int, str]] = []
    for it in items:
        kind, words, digest = it.get("type"), it.get("words"), it.get("digest")
        if kind not in ("PERSON", "EMAIL") or not isinstance(words, int):
            raise ValueError("bad fingerprint")
        if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise ValueError("bad fingerprint")
        out.append((kind, words, digest))
    return KnownFingerprints(key, tuple(out))
