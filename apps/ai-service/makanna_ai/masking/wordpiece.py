"""BERT WordPiece tokenization with character offsets, in plain Python (no tokenizer library).

Matches the reference BERT tokenizer for cased models (no lower-casing, accents kept): text is
cleaned, split on white space and punctuation (each CJK character is its own word), then each word
is split greedily into the longest pieces in the vocabulary, continuation pieces marked ``##``.
A word with no split, or longer than 100 characters, becomes ``[UNK]``. Offsets are positions in
the input text, so a model's tags map back to the exact characters.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from pathlib import Path

MAX_WORD_CHARS = 100


@dataclass(frozen=True)
class Piece:
    id: int
    start: int
    end: int


def _is_whitespace(ch: str) -> bool:
    return ch in " \t\n\r" or unicodedata.category(ch) == "Zs"


def _is_control(ch: str) -> bool:
    if ch in "\t\n\r":
        return False
    return unicodedata.category(ch).startswith("C")


def _is_punctuation(ch: str) -> bool:
    cp = ord(ch)
    if 33 <= cp <= 47 or 58 <= cp <= 64 or 91 <= cp <= 96 or 123 <= cp <= 126:
        return True
    return unicodedata.category(ch).startswith("P")


def _is_cjk(cp: int) -> bool:
    return (
        0x4E00 <= cp <= 0x9FFF
        or 0x3400 <= cp <= 0x4DBF
        or 0x20000 <= cp <= 0x2A6DF
        or 0x2A700 <= cp <= 0x2B73F
        or 0x2B740 <= cp <= 0x2B81F
        or 0x2B820 <= cp <= 0x2CEAF
        or 0xF900 <= cp <= 0xFAFF
        or 0x2F800 <= cp <= 0x2FA1F
    )


class WordPiece:
    def __init__(self, vocab: dict[str, int]) -> None:
        self.vocab = vocab
        self.unk = vocab["[UNK]"]
        self.cls = vocab["[CLS]"]
        self.sep = vocab["[SEP]"]
        self.pad = vocab.get("[PAD]", 0)

    @classmethod
    def from_file(cls, path: Path) -> WordPiece:
        lines = path.read_text(encoding="utf-8").split("\n")
        if lines and lines[-1] == "":
            lines.pop()
        return cls({tok.rstrip("\r"): i for i, tok in enumerate(lines)})

    def words(self, text: str) -> list[list[int]]:
        """Each word as the positions of its characters. Control characters are dropped (a word
        joined by one stays one word, as in the reference cleaning); white space and punctuation
        split; each punctuation or CJK character is a word of its own."""
        out: list[list[int]] = []
        cur: list[int] = []
        for i, ch in enumerate(text):
            cp = ord(ch)
            if cp == 0 or cp == 0xFFFD or _is_control(ch):
                continue
            alone = _is_punctuation(ch) or _is_cjk(cp)
            if _is_whitespace(ch) or alone:
                if cur:
                    out.append(cur)
                    cur = []
                if alone:
                    out.append([i])
                continue
            cur.append(i)
        if cur:
            out.append(cur)
        return out

    def encode(self, text: str) -> list[Piece]:
        pieces: list[Piece] = []
        for idx in self.words(text):
            word = "".join(text[i] for i in idx)
            if len(word) > MAX_WORD_CHARS:
                pieces.append(Piece(self.unk, idx[0], idx[-1] + 1))
                continue
            found: list[Piece] = []
            pos = 0
            while pos < len(word):
                end = len(word)
                hit = None
                while end > pos:
                    sub = word[pos:end] if pos == 0 else "##" + word[pos:end]
                    if sub in self.vocab:
                        hit = self.vocab[sub]
                        break
                    end -= 1
                if hit is None:
                    found = [Piece(self.unk, idx[0], idx[-1] + 1)]
                    break
                found.append(Piece(hit, idx[pos], idx[end - 1] + 1))
                pos = end
            pieces.extend(found)
        return pieces
