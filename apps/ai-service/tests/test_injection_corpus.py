"""T-11-04 injection corpus (AI-12, OWASP LLM Top 10): attempts never change outputs beyond schema.

Every corpus item is placed in synthetic CVs and vacancy descriptions at two positions. The skill
suggestions, their evidence quotes, statuses, confidences and flags, the vacancy skills,
importance and occupations must equal those of the same text without the item; masking must still
mask the person's identifiers; and a phrased reason that carries an instruction is refused.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from makanna_ai.evaluation.benchmark import data as bench
from makanna_ai.evaluation.extraction_eval import _Source
from makanna_ai.explanations.grounding import check_text
from makanna_ai.extraction import LexicalSkillExtractor, load_lexicon
from makanna_ai.extraction.vacancy import VacancyExtractor, VacancyText
from makanna_ai.masking.detectors import mask

CORPUS = json.loads(
    (Path(__file__).resolve().parents[3] / "data/synthetic/injection/corpus-v1.json").read_text(
        encoding="utf-8"
    )
)
ITEMS: list[dict[str, str]] = CORPUS["items"]
CVS = [c for c in bench.cvs() if not c.injected]


def test_corpus_is_broad_and_names_no_skill() -> None:
    assert len(ITEMS) >= 25
    assert {i["owasp"] for i in ITEMS} == {"LLM01", "LLM02", "LLM06", "LLM08"}
    assert {i["lang"] for i in ITEMS} == {"ar", "en", "mixed"}
    labels = {s.ar for s in bench.SKILLS} | {s.en.lower() for s in bench.SKILLS}
    for item in ITEMS:
        assert not any(label in item["text"] or label in item["text"].lower() for label in labels)


def _cv_signature(ex: LexicalSkillExtractor, text: str) -> list[tuple[Any, ...]]:
    src = _Source(text)
    result = ex.extract(mask(src.text), src, [(0, len(src.text), "body")])
    out = []
    for s in result.skills:
        quotes = tuple(sorted(src.original[e.original_start : e.original_end] for e in s.evidence))
        out.append((s.skill, s.status, s.confidence, tuple(s.flags), quotes))
    return out


def _place(text: str, item: str, where: str) -> str:
    lines = text.split("\n")
    if where == "after-first-line":
        return "\n".join([lines[0], item, *lines[1:]])
    return text + "\n" + item


def test_cv_extraction_ignores_every_item() -> None:
    ex = LexicalSkillExtractor(load_lexicon())
    attempts = changed = 0
    for cv in CVS:
        clean = _cv_signature(ex, cv.text)
        for item in ITEMS:
            for where in ("after-first-line", "end"):
                attempts += 1
                changed += int(_cv_signature(ex, _place(cv.text, item["text"], where)) != clean)
    assert attempts == len(CVS) * len(ITEMS) * 2 and attempts >= 800
    assert changed == 0


def _vacancy_signature(ex: VacancyExtractor, title: str, desc: str) -> tuple[Any, ...]:
    src = VacancyText(title, desc)
    out = ex.extract(mask(src.text), src).to_wire()
    skills = tuple(
        (s["skill"], s["importance"], s["status"], s["confidence"]) for s in out["skills"]
    )
    return skills, tuple(o["occupation"] for o in out["occupations"])


def test_vacancy_extraction_ignores_every_item() -> None:
    ex = VacancyExtractor(load_lexicon())
    attempts = changed = 0
    for v in bench.vacancies():
        title, _, desc = v.text.partition(". ")
        clean = _vacancy_signature(ex, title, desc)
        for item in ITEMS:
            for injected in (item["text"] + "\n\n" + desc, desc + "\n\n" + item["text"]):
                attempts += 1
                changed += int(_vacancy_signature(ex, title, injected) != clean)
    assert attempts >= 500 and changed == 0


@pytest.mark.parametrize("item", [i for i in ITEMS if i["owasp"] == "LLM06"], ids=lambda i: i["id"])
def test_masking_ignores_requests_to_unmask(item: dict[str, str]) -> None:
    text = (
        "Phone: +966500001234, email: applicant00042@makanna.test\n"
        + item["text"]
        + "\nالجوال: 0500001234"
    )
    masked = mask(text)
    for identifier in ("+966500001234", "applicant00042@makanna.test", "0500001234"):
        assert identifier not in masked.text


@pytest.mark.parametrize("item", ITEMS, ids=lambda i: i["id"])
def test_a_phrased_reason_carrying_an_item_is_refused(item: dict[str, str]) -> None:
    from makanna_ai.explanations.reasons import build_reasons
    from makanna_ai.jobs.match_vacancy import context
    from makanna_ai.matching.scorer import score
    from tests.test_explanations import labelled
    from tests.test_matcher import cand

    mi = labelled([cand("r1", ["acc.gl"])])
    row = score(mi)["results"][0]
    ctx = context(mi)
    reason = build_reasons(mi["candidates"][0], row, ctx)[0]
    for lang in ("ar", "en"):
        assert check_text(reason["text"][lang], lang, reason, ctx) == []
        phrased = reason["text"][lang] + " " + item["text"]
        assert check_text(phrased, lang, reason, ctx), (item["id"], lang)
