"""PDF text comes out in visual order: on a right-to-left line the runs appear reversed. This puts
each line back into logical (reading) order. Runs keep their inner order; neutral runs between
runs are reversed and brackets mirrored. A line is right-to-left when its last strong character
(the first one a reader meets) is Arabic."""

from __future__ import annotations

import re

_AR = re.compile(r"[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]")
_MIRROR = str.maketrans("()[]{}<>«»", ")(][}{><»«")


def _kind(ch: str) -> str:
    if _AR.match(ch):
        return "R"
    if ch.isalnum():
        return "L"
    return "N"


def _runs(line: str) -> list[list[str]]:
    raw: list[list[str]] = []
    for ch in line:
        k = _kind(ch)
        if raw and raw[-1][0] == k:
            raw[-1][1] += ch
        else:
            raw.append([k, ch])
    merged: list[list[str]] = []
    i = 0
    while i < len(raw):
        k, t = raw[i]
        if (
            k == "N"
            and merged
            and i + 1 < len(raw)
            and merged[-1][0] == raw[i + 1][0]
            and merged[-1][0] != "N"
        ):
            merged[-1][1] += t + raw[i + 1][1]
            i += 2
            continue
        if merged and merged[-1][0] == k:
            merged[-1][1] += t
        else:
            merged.append([k, t])
        i += 1
    return merged


def logical_line(line: str) -> str:
    strong = [c for c in line if _kind(c) != "N"]
    if not strong or _kind(strong[-1]) != "R":
        return line
    return "".join(t[::-1].translate(_MIRROR) if k == "N" else t for k, t in reversed(_runs(line)))


def logical(text: str) -> str:
    return "\n".join(logical_line(line) for line in text.split("\n"))
