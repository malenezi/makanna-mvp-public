"""Arabic normalization with an offset map (A01): later stages read normalized text, evidence
spans are mapped back to the extracted text through ``offsets``."""

from __future__ import annotations

import re
import unicodedata

_DROP = re.compile(
    "[\u064b-\u0652\u0670\u0640\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]"
)
_FOLD = str.maketrans("أإآٱىةؤئ", "اااايهوي")
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize(original: str) -> tuple[str, list[int]]:
    """Returns the normalized text and, for each of its characters, the index in ``original``.

    Steps per character: compatibility forms (Arabic presentation forms, ligatures such as "ﬁ")
    become base letters (NFKC); diacritics, tatweel and direction marks are removed; Eastern digits
    become Latin digits; runs of spaces become one space and runs of blank lines one blank line.
    Letters keep their spelling (سارة stays سارة), so masking and evidence quotes read the real
    words; ``fold`` gives the matching form.
    """
    out: list[str] = []
    offsets: list[int] = []
    for i, ch in enumerate(original):
        for c in unicodedata.normalize("NFKC", ch):
            if _DROP.match(c):
                continue
            c = c.translate(_DIGITS)
            if c in " \t ":
                if out and out[-1] in " \n":
                    continue
                c = " "
            elif c == "\n":
                while out and out[-1] == " ":
                    out.pop()
                    offsets.pop()
                if len(out) >= 2 and out[-1] == "\n" and out[-2] == "\n":
                    continue
            elif c == "\r":
                continue
            out.append(c)
            offsets.append(i)
    while out and out[-1] in " \n":
        out.pop()
        offsets.pop()
    return "".join(out), offsets


def fold(text: str) -> str:
    """Matching form: alef variants, alef maqsura, taa marbuta and hamza carriers folded, one
    character for one, so offsets into ``text`` stay valid."""
    return text.translate(_FOLD)


def language(text: str) -> str:
    ar = sum(1 for c in text if "؀" <= c <= "ۿ")
    la = sum(1 for c in text if c.isascii() and c.isalpha())
    if ar == 0 and la == 0:
        return "none"
    if la == 0 or ar / (ar + la) >= 0.8:
        return "ar"
    if ar == 0 or la / (ar + la) >= 0.8:
        return "en"
    return "mixed"
