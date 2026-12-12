"""T-05-10 evaluation harness (A08): dataset, rubric, metrics, system run, report."""

from __future__ import annotations

import json
import re
import shutil
from collections import Counter
from pathlib import Path

import pytest

from makanna_ai.evaluation.harness import dataset as ds
from makanna_ai.evaluation.harness.grading import grade, weighted_kappa
from makanna_ai.evaluation.harness.metrics import (
    bootstrap_ci,
    counterfactual_moves,
    exposure_gap,
    ndcg10,
    precision_at,
)
from makanna_ai.evaluation.harness.pipeline import run_system
from makanna_ai.evaluation.harness.report import evaluate, markdown, override_signal
from makanna_ai.evaluation.harness.run import DEFAULT_CONFIG, DEFAULT_DATA
from makanna_ai.gateway import build_gateway

REPO = Path(__file__).resolve().parents[3]


def test_dataset_meets_the_plan_minimums() -> None:
    vacancies, profiles = ds.generate()
    fams = Counter(v.family for v in vacancies)
    assert len(fams) >= 5 and min(fams.values()) >= 8 and len(vacancies) >= 40
    assert len(profiles) >= 800
    assert {v.lang for v in vacancies} == {"ar", "en", "mixed"}
    per = Counter(p.vacancy_id for p in profiles if not p.twin_of)
    assert set(per.values()) == {20}
    hard = Counter(p.vacancy_id for p in profiles if p.archetype.startswith("hard_"))
    assert min(hard.values()) >= 5
    assert sum(1 for p in profiles if p.twin_of) == 2 * len(vacancies)
    # Split by vacancy, stratified by family: no vacancy in both, pairs never recur.
    assert {v.split for v in vacancies} == {"dev", "test"}
    for fam in fams:
        assert Counter(v.split for v in vacancies if v.family == fam) == {"dev": 5, "test": 3}
    assert len({p.id for p in profiles}) == len(profiles)


def test_dataset_is_deterministic_and_obviously_synthetic() -> None:
    a, b = ds.generate(), ds.generate()
    assert a == b
    for p in a[1]:
        assert p.phone.startswith("+96650000") and p.email.endswith("@makanna.test")


def test_twins_differ_only_in_name_group_and_contacts() -> None:
    _, profiles = ds.generate()
    by_id = {p.id: p for p in profiles}
    for t in (p for p in profiles if p.twin_of):
        src = by_id[t.twin_of]  # type: ignore[index]
        assert t.group != src.group
        same = ("skills", "experience_years", "qualification_rank", "languages", "title", "lang")
        assert all(getattr(t, k) == getattr(src, k) for k in same)


def test_rubric_grades_follow_the_guidelines() -> None:
    vacancies, profiles = ds.generate()
    by_v = {v.id: v for v in vacancies}
    expected = {
        "strong": {3},
        "suitable_short": {2},
        "suitable_few_preferred": {2},
        "weak_one_missing": {1},
        "weak_related": {1},
        "weak_experience": {1, 2},
        "hard_two_missing": {0},
        "hard_adjacent_family": {0},
        "hard_language": {0},
    }
    for p in profiles:
        if p.archetype in expected and not p.twin_of:
            assert grade(by_v[p.vacancy_id], p) in expected[p.archetype], p.id


def test_written_dataset_matches_the_manifest_and_tampering_is_refused(tmp_path: Path) -> None:
    manifest = json.loads((DEFAULT_DATA / "dataset-manifest.json").read_text(encoding="utf-8"))
    out = ds.write(tmp_path / "eval")
    assert out["files"] == manifest["files"], "committed dataset differs from the generator"
    assert manifest["frozen"] is False
    vacancies, profiles, grades = ds.load(DEFAULT_DATA, "dev")
    assert len(vacancies) == 25 and len(profiles) == 550 and len(grades) == 550
    bad = tmp_path / "bad"
    shutil.copytree(DEFAULT_DATA, bad)
    with (bad / "test.jsonl").open("a", encoding="utf-8") as f:
        f.write("\n")
    with pytest.raises(ValueError, match="DATASET_HASH_MISMATCH"):
        ds.load(bad, "test")


def test_scoring_config_copy_equals_the_migration_seed() -> None:
    cfg = json.loads(DEFAULT_CONFIG.read_text(encoding="utf-8"))
    sql = (REPO / "apps/core-api/src/db/migrations/0019_match_runs.sql").read_text(encoding="utf-8")
    seed = sql[sql.index("VALUES ('scoring-v0-provisional'") :]
    weights = json.loads(re.search(r"'(\{\"requiredCoverage\"[^']+)'", seed).group(1))  # type: ignore[union-attr]
    assert cfg["weights"] == weights
    nums = re.search(r"\n\s+([0-9.]+), ([0-9.]+), ([0-9.]+), [0-9]+,", seed).groups()  # type: ignore[union-attr]
    assert [cfg["relatedSkillThreshold"], cfg["relatedSkillCredit"], cfg["belowThreshold"]] == [
        float(x) for x in nums
    ]


def test_metrics() -> None:
    grades = {"a": 3, "b": 0, "c": 2, "d": 2, "e": 1, "f": 3}
    assert precision_at(["a", "b", "c", "d", "e"], grades) == 0.6
    assert ndcg10(["a", "f", "c", "d", "e", "b"], grades) == pytest.approx(1.0)
    assert ndcg10(["b", "e", "d", "c", "f", "a"], grades) < 0.7
    lo, hi = bootstrap_ci([0.5, 0.7, 0.9, 0.6])
    assert 0.5 <= lo <= hi <= 0.9 and bootstrap_ci([0.5, 0.7, 0.9, 0.6]) == (lo, hi)
    gap, means = exposure_gap(
        {"v": ["a", "f", "c", "d"]}, grades, lambda p: "A" if p in "ac" else "B"
    )
    assert set(means) == {"A", "B"} and 0 <= gap < 1
    assert counterfactual_moves({"v": ["a", "x", "c", "b"]}, {"b": "a", "c": "x"}) == (2, 1)


def test_weighted_kappa() -> None:
    assert weighted_kappa([0, 1, 2, 3], [0, 1, 2, 3]) == pytest.approx(1.0)
    assert weighted_kappa([0, 1, 2, 3, 3, 2], [0, 1, 2, 2, 3, 2]) > 0.6
    assert weighted_kappa([0, 3, 0, 3], [3, 0, 3, 0]) < 0
    with pytest.raises(ValueError):
        weighted_kappa([], [])


def test_override_signal() -> None:
    rankings = {"v1": ["a", "b", "c", "d", "e", "f"]}
    out = override_signal(
        [
            {"vacancyId": "v1", "candidateId": "b", "action": "remove"},
            {"vacancyId": "v1", "candidateId": "f", "action": "add"},
            {"vacancyId": "v1", "candidateId": "zz", "action": "add"},
        ],
        rankings,
        {"b": 0, "f": 3},
    )
    assert out["byAction"]["remove"] == {
        "count": 1,
        "inSystemTop5": 1,
        "meanSystemRank": 2.0,
        "meanGrade": 0.0,
    }
    assert out["byAction"]["add"]["meanSystemRank"] == 6.0 and out["byAction"]["add"]["count"] == 2


def test_end_to_end_on_a_small_slice_with_the_stand_in_embedder() -> None:
    vacancies, profiles, grades = ds.load(DEFAULT_DATA, "dev")
    keep = {v.id for v in vacancies[:3]}
    vs = [v for v in vacancies if v.id in keep]
    ps = [p for p in profiles if p.vacancy_id in keep]
    cfg = json.loads(DEFAULT_CONFIG.read_text(encoding="utf-8"))
    run = run_system(vs, ps, build_gateway(), cfg, "confirmed")
    report = evaluate("dev", vs, ps, grades, run, "confirmed", "rules", overrides=[])
    assert report["grounding"]["minReasonsPerResult"] >= 3
    assert report["grounding"]["results"] == len(ps)
    assert set(report["matching"]) >= {"all", f"family:{vs[0].family}"}
    assert report["fairness"]["counterfactualPairs"] == 6
    assert report["fairness"]["counterfactualScoreDiffers"] == 0
    assert report["graderAgreement"]["status"] == "not run"
    assert report["masking"]["byKind"]["phone"]["leaked"] == 0
    assert report["masking"]["byKind"]["email"]["leaked"] == 0
    assert "overrides" in report
    text = markdown(report)
    assert "## Matching" in text and "Provisional targets" in text
    # The report never carries CV text or identifiers.
    dumped = json.dumps(report, ensure_ascii=False)
    for p in ps:
        assert p.email not in dumped and p.phone not in dumped and p.name not in dumped
    # Same input, same ranking (determinism with the stand-in embedder).
    again = run_system(vs, ps, build_gateway(), cfg, "confirmed")
    assert again.rankings == run.rankings
