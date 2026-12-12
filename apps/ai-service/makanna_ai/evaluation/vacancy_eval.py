"""Vacancy extraction evaluation on synthetic data (T-05-06; evaluation plan "job-family accuracy;
required/preferred F1"; feeds the T-05-10 harness).

Sixty synthetic vacancies, labelled by construction: each of the ten sample occupations in Arabic
and English, in three layouts:

- ``sections``: skills named under a requirements heading and a preferred heading;
- ``cues``: skills named in sentences carrying their own cue ("يشترط", "a plus"), no headings;
- ``duties``: responsibilities written as activity sentences (the T-05-12 benchmark sentences, so
  the skill is never named and its importance is not stated), plus one "not required" distractor.

A third of the titles are generic ("وظيفة شاغرة", "Job opening"), so the occupation must come from
the skills alone. Measured: skill precision, recall and F1; importance accuracy where the text
states it; importance left empty where it does not; distractors never offered as required or
preferred; occupation top-1 and top-3 accuracy and job-family accuracy; spans inside the text.

Limitation, stated with every report: the lexicon, the occupation names and these templates were
written by the same team, so the figures are a construction-set check, not an independent estimate
(CF-13 deferred). Real vacancy wording will score lower.
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass
from typing import Any

from makanna_ai.evaluation.benchmark import data as bench
from makanna_ai.extraction import load_lexicon
from makanna_ai.extraction.vacancy import VacancyExtractor, VacancyText
from makanna_ai.masking import mask

SEED = 20261212
GENERIC_TITLE = {"ar": "وظيفة شاغرة", "en": "Job opening"}


@dataclass(frozen=True)
class VacancyCase:
    id: str
    layout: str
    lang: str
    title: str
    description: str
    occupation: str
    family: str
    importance: dict[str, str | None]  # gold skill -> required | preferred | None (unstated)
    distractor: str | None = None  # a skill the text says is not required


def _name(skill: str, lang: str) -> str:
    return bench.BY_ID[skill].ar if lang == "ar" else bench.BY_ID[skill].en


def cases() -> list[VacancyCase]:
    rng = random.Random(SEED)  # noqa: S311 - synthetic data, not security
    lx = load_lexicon()
    out: list[VacancyCase] = []
    k = 0
    for occ in lx.occupations:
        core = list(occ.skills)
        others = [s.id for s in bench.SKILLS if s.id not in core]
        for lang in ("ar", "en"):
            for layout in ("sections", "cues", "duties"):
                k += 1
                labels = [t.text for t in occ.terms if t.lang == lang]
                title = GENERIC_TITLE[lang] if k % 3 == 0 else rng.choice(labels)
                req = core[: max(1, len(core) - 1)]
                pref = core[len(req) :]
                pick = rng.choice(others)
                distractor: str | None = pick
                gold: dict[str, str | None] = {}
                if layout == "sections":
                    gold.update({s: "required" for s in req} | {s: "preferred" for s in pref})
                    sep = "، " if lang == "ar" else ", "
                    r, p = (
                        sep.join(_name(s, lang) for s in req),
                        sep.join(_name(s, lang) for s in pref),
                    )
                    desc = (
                        f"المتطلبات: {r}\n" + (f"المهارات المفضلة: {p}\n" if p else "")
                        if lang == "ar"
                        else f"Requirements: {r}\n" + (f"Nice to have: {p}\n" if p else "")
                    )
                    distractor = None
                elif layout == "cues":
                    gold.update({s: "required" for s in req} | {s: "preferred" for s in pref})
                    lines = [
                        (f"يشترط إتقان {_name(s, 'ar')}." if lang == "ar" else
                         f"{_name(s, 'en')} is required.")
                        for s in req
                    ] + [
                        (f"يفضل الإلمام بـ {_name(s, 'ar')}." if lang == "ar" else
                         f"{_name(s, 'en')} is a plus.")
                        for s in pref
                    ]  # fmt: skip
                    d = pick
                    lines.append(
                        f"لا يشترط {_name(d, 'ar')}."
                        if lang == "ar"
                        else f"{_name(d, 'en')} is not required."
                    )
                    desc = "\n".join(lines)
                else:
                    gold.update({s: None for s in core})
                    head = "المهام:" if lang == "ar" else "Responsibilities:"
                    sentences = [bench._sentence(s, lang) for s in core]
                    d = pick
                    tail = (
                        f"لا يشترط {_name(d, 'ar')}."
                        if lang == "ar"
                        else f"{_name(d, 'en')} is not required."
                    )
                    desc = "\n".join([head, *sentences, tail])
                out.append(
                    VacancyCase(
                        f"vac-{occ.code}-{lang}-{layout}",
                        layout,
                        lang,
                        title,
                        desc,
                        occ.code,
                        occ.family,
                        gold,
                        distractor,
                    )
                )
    return out


def _prf(tp: int, fp: int, fn: int) -> dict[str, float]:
    p = tp / (tp + fp) if tp + fp else 1.0
    r = tp / (tp + fn) if tp + fn else 1.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(f, 3)}


def evaluate(items: list[VacancyCase] | None = None) -> dict[str, Any]:
    items = cases() if items is None else items
    ex = VacancyExtractor(load_lexicon())
    fam = {o.code: o.family for o in ex.lexicon.occupations}
    groups: dict[tuple[str, str], dict[str, int]] = {}
    spans_ok = spans_total = 0
    for c in items:
        source = VacancyText(c.title, c.description)
        out = ex.extract(mask(source.text), source)
        found = {s.skill: s for s in out.skills if "negated" not in s.flags}
        for s in out.skills:
            for e in s.evidence:
                part = c.title if e.part == "title" else c.description
                spans_total += 1
                spans_ok += int(0 <= e.start < e.end <= len(part))
        occ = [o.occupation for o in out.occupations]
        for key in ((c.layout, c.lang), ("all", c.lang), ("all", "all")):
            g = groups.setdefault(
                key,
                {k: 0 for k in ("n", "tp", "fp", "fn", "imp_n", "imp_ok", "uns_n", "uns_ok",
                                "dis_n", "dis_ok", "top1", "top3", "family")},
            )  # fmt: skip
            g["n"] += 1
            gold = set(c.importance)
            g["tp"] += len(gold & set(found))
            g["fp"] += len(set(found) - gold)
            g["fn"] += len(gold - set(found))
            for skill, want in c.importance.items():
                if skill not in found:
                    continue
                if want is None:
                    g["uns_n"] += 1
                    g["uns_ok"] += int(found[skill].importance is None)
                else:
                    g["imp_n"] += 1
                    g["imp_ok"] += int(found[skill].importance == want)
            if c.distractor:
                g["dis_n"] += 1
                g["dis_ok"] += int(c.distractor not in found)
            g["top1"] += int(bool(occ) and occ[0] == c.occupation)
            g["top3"] += int(c.occupation in occ)
            g["family"] += int(bool(occ) and fam[occ[0]] == c.family)
    report: dict[str, Any] = {
        "extractor": ex.version,
        "lexicon": ex.lexicon.version,
        "cases": len(items),
        "spansInText": round(spans_ok / spans_total, 4) if spans_total else 1.0,
        "spans": spans_total,
        "groups": {},
        "limitation": (
            "Synthetic, labelled by construction. Lexicon, occupation names and templates were "
            "written by the same team: not an independent estimate (CF-13 deferred)."
        ),
    }
    for (layout, lang), g in sorted(groups.items()):
        report["groups"][f"{layout}/{lang}"] = {
            "cases": g["n"],
            "skills": _prf(g["tp"], g["fp"], g["fn"]),
            "importanceAccuracy": round(g["imp_ok"] / g["imp_n"], 3) if g["imp_n"] else None,
            "unstatedLeftEmpty": round(g["uns_ok"] / g["uns_n"], 3) if g["uns_n"] else None,
            "distractorsNotOffered": round(g["dis_ok"] / g["dis_n"], 3) if g["dis_n"] else None,
            "occupationTop1": round(g["top1"] / g["n"], 3),
            "occupationTop3": round(g["top3"] / g["n"], 3),
            "jobFamilyAccuracy": round(g["family"] / g["n"], 3),
        }
    return report


def main() -> None:  # pragma: no cover - CLI
    print(json.dumps(evaluate(), indent=2, ensure_ascii=False))


if __name__ == "__main__":  # pragma: no cover
    main()
