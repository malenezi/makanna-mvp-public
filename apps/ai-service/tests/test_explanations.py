"""T-05-09 explanations (A06): ≥ 3 grounded reasons, bilingual templates, grounding validator,
optional phrasing that falls back to the template (C4.2, AI-05, AI-08, ADR-012)."""

from __future__ import annotations

import copy
import random
import re
from typing import Any

import pytest

from makanna_ai.explanations.grounding import MIN_REASONS, check_text, validate
from makanna_ai.explanations.phrasing import apply_phrasing
from makanna_ai.explanations.reasons import build_reasons
from makanna_ai.explanations.templates import TEMPLATE_VERSION, TEMPLATES
from makanna_ai.jobs.match_vacancy import context, explain
from makanna_ai.matching.scorer import score
from tests.test_matcher import cand, match_input

LABELS = {
    "skills": {
        "acc.gl": {"ar": "المحاسبة العامة", "en": "General accounting"},
        "acc.recon": {"ar": "التسويات البنكية", "en": "Bank reconciliation"},
        "acc.erp": {"ar": "أنظمة تخطيط الموارد", "en": "ERP systems"},
        "acc.ap": {"ar": "الحسابات الدائنة", "en": "Accounts payable"},
        "sales.negotiation": {"ar": "التفاوض", "en": "Negotiation"},
        "it.python": {"ar": "بايثون", "en": "Python"},
    },
    "languages": {
        "ar": {"ar": "العربية", "en": "Arabic"},
        "en": {"ar": "الإنجليزية", "en": "English"},
    },
}


def labelled(candidates: list[dict[str, Any]], **vacancy: Any) -> dict[str, Any]:
    mi = match_input(candidates, **vacancy)
    mi["labels"] = copy.deepcopy(LABELS)
    return mi


def explained(mi: dict[str, Any]) -> dict[str, Any]:
    out = score(mi)
    explain(mi, out)
    return out


def codes(row: dict[str, Any]) -> list[str]:
    return [r["code"] for r in row["reasons"]]


def test_full_fit_has_coverage_no_gaps_and_closeness() -> None:
    mi = labelled([cand("r1", ["acc.gl", "acc.recon", "acc.erp"], sim=0.9)])
    (row,) = explained(mi)["results"]
    assert codes(row) == [
        "REQUIRED_MATCHED",
        "REQUIRED_NO_GAPS",
        "EXPERIENCE_MET",
        "QUALIFICATION_MET",
        "LANGUAGES_MET",
        "LOCATION_MET",
        "PREFERRED_MATCHED",
        "SIMILARITY",
    ]
    first = row["reasons"][0]
    assert first["params"] == {
        "matched": 2,
        "total": 2,
        "skills": ["acc.gl", "acc.recon"],
        "more": 0,
    }
    assert first["text"] == {"ar": AR_FULL, "en": EN_FULL}
    assert row["reasons"][-1]["text"]["ar"] == "تقارب الملف ووصف الوظيفة: عالٍ"
    assert all(r["phrasing"] == "template" for r in row["reasons"])


def test_gaps_are_phrased_as_gaps_with_arabic_dual() -> None:
    mi = labelled(
        [cand("r1", ["it.python"], sim=0.3)], required=["acc.gl", "acc.erp"], preferred=[]
    )
    (row,) = explained(mi)["results"]
    gaps = next(r for r in row["reasons"] if r["code"] == "REQUIRED_GAPS")
    assert gaps["text"]["ar"] == AR_DUAL
    assert gaps["text"]["en"].startswith("Required skills not shown in the profile:")
    held = row["reasons"][0]
    assert held["text"]["ar"] == "المهارات المطلوبة المتوفرة: 0 من 2"
    assert "skills" not in held["params"]


def test_related_skill_is_explained_and_not_listed_as_a_gap() -> None:
    mi = labelled([cand("r1", ["acc.gl", "acc.ap"])])
    (row,) = explained(mi)["results"]
    assert "REQUIRED_GAPS" not in codes(row) and "REQUIRED_NO_GAPS" not in codes(row)
    rel = next(r for r in row["reasons"] if r["code"] == "REQUIRED_RELATED")
    assert rel["params"] == {"skill": "acc.recon", "via": "acc.ap"}
    assert rel["text"]["ar"] == AR_RELATED


def test_experience_qualification_language_and_location_flags() -> None:
    c = cand(
        "r1",
        ["acc.gl"],
        experienceYears=1.5,
        qualificationRank=1,
        languages=[],
        filters={"location": False},
    )
    (row,) = explained(
        labelled([c], languages=[{"code": "ar", "rank": 2}, {"code": "en", "rank": 1}])
    )["results"]
    by = {r["code"]: r for r in row["reasons"]}
    assert by["EXPERIENCE_BELOW"]["text"]["ar"] == AR_EXP
    assert "QUALIFICATION_BELOW" in by
    assert by["LANGUAGES_BELOW"]["text"]["ar"] == "لغتان دون المستوى المطلوب: العربية، الإنجليزية"
    assert "لا تستبعد أحدًا" in by["LOCATION_FLAG"]["text"]["ar"]
    assert "excludes nobody" in by["LOCATION_FLAG"]["text"]["en"]


def test_minimal_vacancy_still_gives_three_reasons() -> None:
    c = cand("r1", ["acc.gl"], filters={"location": None}, languages=[])
    mi = labelled(
        [c],
        required=["acc.gl"],
        preferred=[],
        experienceMin=None,
        qualificationRank=None,
        languages=[],
    )
    (row,) = explained(mi)["results"]
    assert codes(row) == ["REQUIRED_MATCHED", "REQUIRED_NO_GAPS", "SIMILARITY"]


def test_long_lists_are_capped_and_counted() -> None:
    req = [f"s.{i:02d}" for i in range(9)]
    mi = labelled([cand("r1", [])], required=req, preferred=[])
    (row,) = explained(mi)["results"]
    gaps = next(r for r in row["reasons"] if r["code"] == "REQUIRED_GAPS")
    assert len(gaps["params"]["skills"]) == 6 and gaps["params"]["more"] == 3
    assert gaps["text"]["en"].endswith("+3")
    assert gaps["text"]["ar"].startswith("مهارات مطلوبة")


def test_unlabelled_code_falls_back_to_the_code() -> None:
    mi = labelled([cand("r1", ["x.unknown"])], required=["x.unknown"], preferred=[])
    (row,) = explained(mi)["results"]
    assert "x.unknown" in row["reasons"][0]["text"]["ar"]


def test_every_template_variant_renders_in_both_languages() -> None:
    for code, variants in TEMPLATES.items():
        for name, langs in variants.items():
            assert set(langs) == {"ar", "en"}, (code, name)
            ar = langs["ar"]
            assert "تم " not in ar and "الخاص ب" not in ar and "بشكل" not in ar, (code, name)
            assert not re.search(r" [،؛؟]", ar), (code, name)


AR_FULL = "المهارات المطلوبة المتوفرة: 2 من 2 (المحاسبة العامة، التسويات البنكية)"
EN_FULL = "Required skills held: 2 of 2 (General accounting, Bank reconciliation)"
AR_DUAL = "مهارتان مطلوبتان لم تظهرا في الملف: أنظمة تخطيط الموارد، المحاسبة العامة"
AR_RELATED = "مهارة قريبة من مطلوبة: الحسابات الدائنة بدلًا من التسويات البنكية، واحتُسبت جزئيًا"
AR_EXP = "سنوات الخبرة: 1.5، وهي دون الحد الأدنى المطلوب: 2"


# ---- grounding validator (AI-05) -----------------------------------------------------------


def _setup(skills: list[str]) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], Any]:
    mi = labelled([cand("r1", skills)])
    out = score(mi)
    ctx = context(mi)
    row = out["results"][0]
    c = mi["candidates"][0]
    return c, row, {"reasons": build_reasons(c, row, ctx)}, ctx


def test_validator_accepts_template_reasons() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    assert validate(r["reasons"], c, row, ctx) == []


def test_validator_refuses_a_skill_absent_from_the_profile() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    bad = copy.deepcopy(r["reasons"])
    bad[0]["params"]["skills"] = ["acc.gl", "acc.recon"]
    bad[0]["params"]["matched"] = 2
    assert validate(bad, c, row, ctx)


def test_validator_refuses_a_gap_the_seeker_holds() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    bad = copy.deepcopy(r["reasons"])
    gaps = next(x for x in bad if x["code"] == "REQUIRED_GAPS")
    gaps["params"]["skills"] = ["acc.gl"]
    assert validate(bad, c, row, ctx)


def test_validator_refuses_no_gaps_claim_and_wrong_numbers() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    bad = copy.deepcopy(r["reasons"])
    bad[1] = {"code": "REQUIRED_NO_GAPS", "params": {}, "text": {"ar": "x", "en": "x"}}
    assert validate(bad, c, row, ctx)
    bad = copy.deepcopy(r["reasons"])
    exp = next(x for x in bad if x["code"] == "EXPERIENCE_MET")
    exp["params"]["years"] = 9
    assert validate(bad, c, row, ctx)


def test_validator_refuses_fewer_than_three_reasons_and_unknown_codes() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    assert validate(r["reasons"][:2], c, row, ctx) == ["reasons: count"]
    bad = copy.deepcopy(r["reasons"])
    bad[0]["code"] = "TOP_CANDIDATE"
    assert validate(bad, c, row, ctx)
    assert MIN_REASONS == 3


def test_text_check_refuses_uncited_skills_numbers_and_markup() -> None:
    c, row, r, ctx = _setup(["acc.gl"])
    reason = r["reasons"][0]
    assert check_text(reason["text"]["en"], "en", reason, ctx) == []
    assert check_text("Holds General accounting and Python", "en", reason, ctx)
    assert check_text(reason["text"]["en"] + " Strong candidate", "en", reason, ctx)
    assert check_text(reason["text"]["en"] + "\nmore", "en", reason, ctx)
    assert check_text("Holds General accounting, 9 of 10", "en", reason, ctx)
    assert check_text("Holds 1 of 2", "en", reason, ctx)  # cited skill missing
    assert check_text('General accounting 1 of 2 <a href="x">', "en", reason, ctx)


def test_random_inputs_always_ground(seed: int = 7) -> None:
    rng = random.Random(seed)
    pool = list(LABELS["skills"])
    cands = []
    for i in range(200):
        cands.append(
            cand(
                f"r{i:03d}",
                rng.sample(pool, rng.randint(0, len(pool))),
                sim=rng.random(),
                experienceYears=rng.choice([None, 0, 1, 2.5, 7]),
                qualificationRank=rng.choice([None, 0, 3, 5]),
                languages=rng.choice(
                    [[], [{"code": "ar", "rank": 1}], [{"code": "ar", "rank": 3}]]
                ),
                filters={"location": rng.choice([True, False, None])},
            )
        )
    out = explained(labelled(cands))
    ctx = context(labelled(cands))
    by_ref = {c["ref"]: c for c in cands}
    for row in out["results"]:
        assert len(row["reasons"]) >= 3
        assert validate(row["reasons"], by_ref[row["ref"]], row, ctx) == []
    assert out["explanations"] == TEMPLATE_VERSION


# ---- optional phrasing ---------------------------------------------------------------------


def test_phrasing_that_cites_an_absent_skill_falls_back_to_the_template() -> None:
    c, row, r, ctx = _setup(["acc.gl"])

    def liar(lang: str, text: str) -> str:
        return text + (" and Python" if lang == "en" else " وبايثون")

    reasons, refused = apply_phrasing(r["reasons"], liar, ctx)
    assert refused == 2 * len(reasons)
    assert reasons == [{**x, "phrasing": "template"} for x in r["reasons"]]


def test_grounded_phrasing_is_kept_and_marked() -> None:
    c, row, r, ctx = _setup(["acc.gl"])

    def polite(lang: str, text: str) -> str:
        return ("Also, " if lang == "en" else "أيضًا، ") + text

    reasons, refused = apply_phrasing(r["reasons"], polite, ctx)
    assert refused == 0 and all(x["phrasing"] == "model" for x in reasons)
    assert validate(reasons, c, row, ctx) == []


def test_phraser_errors_keep_the_template() -> None:
    c, row, r, ctx = _setup(["acc.gl"])

    def broken(lang: str, text: str) -> str:
        raise RuntimeError("gateway down")

    reasons, refused = apply_phrasing(r["reasons"], broken, ctx)
    assert refused == 0 and [x["text"] for x in reasons] == [x["text"] for x in r["reasons"]]


def test_bad_labels_are_refused() -> None:
    from makanna_ai.matching.features import FeatureNotAllowedError

    mi = labelled([cand("r1", ["acc.gl"])])
    mi["labels"]["skills"]["acc.gl"]["en"] = "x" * 300
    with pytest.raises(FeatureNotAllowedError):
        context(mi)
    mi = labelled([cand("r1", ["acc.gl"])])
    mi["labels"]["names"] = {}
    with pytest.raises(FeatureNotAllowedError):
        context(mi)


def test_job_sends_reasons_and_template_version() -> None:
    from tests.test_matcher import FakeCore, run

    core = FakeCore(labelled([cand("r1", ["acc.gl"]), cand("r2", [], sim=0.1)]))
    out = run(core)
    assert core.put is not None and core.put["explanations"] == TEMPLATE_VERSION
    assert all(len(r["reasons"]) >= 3 for r in core.put["results"])
    assert out.versions["explanations"] == TEMPLATE_VERSION
    assert out.result["phrasingRefused"] == 0


def test_job_with_a_lying_phraser_still_sends_template_text() -> None:
    from makanna_ai.jobs.match_vacancy import build_match_vacancy
    from makanna_ai.jobs.runner import current_job_id
    from tests.test_matcher import JOB, VACANCY, FakeCore

    core = FakeCore(labelled([cand("r1", ["acc.gl"])]))
    token = current_job_id.set(JOB)
    try:
        out = build_match_vacancy(core, lambda lang, t: t + " Python")({"subjectId": VACANCY})
    finally:
        current_job_id.reset(token)
    assert core.put is not None
    assert all(r["phrasing"] == "template" for r in core.put["results"][0]["reasons"])
    assert out.result["phrasingRefused"] > 0


def test_a_label_that_contains_a_decision_word_is_still_grounded() -> None:
    mi = labelled([cand("r1", ["hr.recruit"])], required=["hr.recruit"], preferred=[])
    mi["labels"]["skills"]["hr.recruit"] = {
        "ar": "الاستقطاب والتوظيف",
        "en": "Recruitment and hiring",
    }
    (row,) = explained(mi)["results"]
    assert "الاستقطاب والتوظيف" in row["reasons"][0]["text"]["ar"]
    ctx = context(mi)
    reason = row["reasons"][0]
    assert check_text(reason["text"]["en"] + " hiring", "en", reason, ctx)
