"""T-05-08 matcher (A05): determinism, allow-list, components, ranking (AI-04, AI-07, BR-02)."""

from __future__ import annotations

import copy
import random
from typing import Any

import pytest

from makanna_ai.jobs.core_client import CoreRefusedError
from makanna_ai.jobs.match_vacancy import build_match_vacancy
from makanna_ai.jobs.runner import StageError, current_job_id
from makanna_ai.matching.features import PROTECTED_ATTRIBUTES, FeatureNotAllowedError
from makanna_ai.matching.scorer import COMPONENTS, score

JOB = "11111111-1111-4111-8111-111111111111"
VACANCY = "33333333-3333-4333-8333-333333333333"
CONFIG = {
    "version": "scoring-v0-provisional",
    "weights": {
        "requiredCoverage": 0.35,
        "preferredCoverage": 0.15,
        "semanticSimilarity": 0.25,
        "experienceRelevance": 0.15,
        "qualificationsLanguages": 0.10,
    },
    "relatedSkillThreshold": 0.85,
    "relatedSkillCredit": 0.5,
    "belowThreshold": 0.40,
}


def cand(ref: str, skills: list[str], sim: float = 0.7, **over: Any) -> dict[str, Any]:
    c: dict[str, Any] = {
        "ref": ref,
        "skills": skills,
        "similarity": sim,
        "experienceYears": 3,
        "qualificationRank": 3,
        "languages": [{"code": "ar", "rank": 3}],
        "filters": {"location": True},
    }
    c.update(over)
    return c


def match_input(candidates: list[dict[str, Any]], **vacancy: Any) -> dict[str, Any]:
    v: dict[str, Any] = {
        "required": ["acc.gl", "acc.recon"],
        "preferred": ["acc.erp"],
        "experienceMin": 2,
        "experienceMax": 5,
        "qualificationRank": 3,
        "languages": [{"code": "ar", "rank": 2}],
    }
    v.update(vacancy)
    return {
        "inputFormat": "match-input-v1",
        "vacancyId": VACANCY,
        "config": CONFIG,
        "vacancy": v,
        "skillSimilarity": {"acc.recon": {"acc.ap": 0.9, "sales.negotiation": 0.79}},
        "embedding": {"model": "BAAI/bge-m3", "modelVersion": "5617a9f6"},
        "candidates": candidates,
    }


def test_full_fit_scores_one_and_components_are_reported() -> None:
    out = score(match_input([cand("r1", ["acc.gl", "acc.recon", "acc.erp"], sim=1.0)]))
    (r,) = out["results"]
    assert r["composite"] == 1.0 and r["rank"] == 1 and not r["belowThreshold"]
    assert set(r["components"]) == set(COMPONENTS)
    assert r["evidence"]["requiredMatched"] == ["acc.gl", "acc.recon"]
    assert out["scorer"] == "composite-v1" and out["configVersion"] == "scoring-v0-provisional"


def test_weights_follow_the_configuration() -> None:
    c = cand("r1", ["acc.gl"], sim=0.5, experienceYears=1, qualificationRank=1, languages=[])
    r = score(match_input([c]))["results"][0]
    comp = r["components"]
    assert comp == {
        "requiredCoverage": 0.5,
        "preferredCoverage": 0.0,
        "semanticSimilarity": 0.5,
        "experienceRelevance": 0.5,
        "qualificationsLanguages": 0.0,
    }
    expected = 0.35 * 0.5 + 0.15 * 0 + 0.25 * 0.5 + 0.15 * 0.5 + 0.10 * 0
    assert r["composite"] == pytest.approx(expected, abs=1e-6)


def test_a_related_skill_earns_partial_credit_above_the_threshold_only() -> None:
    near = score(match_input([cand("r1", ["acc.gl", "acc.ap"])]))["results"][0]
    assert near["components"]["requiredCoverage"] == 0.75
    assert near["evidence"]["requiredRelated"] == [
        {"skill": "acc.recon", "via": "acc.ap", "similarity": 0.9}
    ]
    far = score(match_input([cand("r1", ["acc.gl", "sales.negotiation"])]))["results"][0]
    assert far["components"]["requiredCoverage"] == 0.5
    assert far["evidence"]["requiredMissing"] == ["acc.recon"]


def test_unused_components_are_not_applicable_and_weights_rescale() -> None:
    inp = match_input(
        [cand("r1", ["acc.gl", "acc.recon"], sim=1.0, experienceYears=None)],
        preferred=[],
        experienceMin=None,
        qualificationRank=None,
        languages=[],
    )
    r = score(inp)["results"][0]
    assert r["components"]["preferredCoverage"] is None
    assert r["components"]["experienceRelevance"] is None
    assert r["components"]["qualificationsLanguages"] is None
    assert r["composite"] == 1.0


def test_same_input_same_ranking_whatever_the_order() -> None:
    rng = random.Random(20261212)
    skills = ["acc.gl", "acc.recon", "acc.erp", "acc.ap", "hr.payroll"]
    pool = [
        cand(f"r{i:03d}", rng.sample(skills, rng.randint(0, 4)), sim=round(rng.random(), 3))
        for i in range(300)
    ]
    first = score(match_input(pool))
    shuffled = copy.deepcopy(pool)
    rng.shuffle(shuffled)
    again = score(match_input(shuffled))
    assert [r["ref"] for r in first["results"]] == [r["ref"] for r in again["results"]]
    assert score(match_input(pool)) == first  # identical, hash included
    ranks = [r["rank"] for r in first["results"]]
    assert ranks == list(range(1, 301))


def test_ties_break_on_required_coverage_then_similarity_then_ref() -> None:
    a = cand("b", ["acc.gl", "acc.recon"], sim=0.6)
    b = cand("a", ["acc.gl", "acc.recon"], sim=0.6)
    out = score(match_input([a, b]))
    assert [r["ref"] for r in out["results"]] == ["a", "b"]


@pytest.mark.parametrize("attr", sorted(PROTECTED_ATTRIBUTES))
def test_protected_attributes_fail_the_run(attr: str) -> None:
    c = cand("r1", ["acc.gl"])
    c[attr] = "x"
    with pytest.raises(FeatureNotAllowedError) as e:
        score(match_input([c]))
    assert e.value.code == "PROTECTED_ATTRIBUTE"


def test_unknown_features_fail_the_run_on_either_side() -> None:
    with pytest.raises(FeatureNotAllowedError) as e:
        score(match_input([cand("r1", ["acc.gl"], salaryExpectation=5000)]))
    assert e.value.code == "FEATURE_NOT_ALLOWED"
    with pytest.raises(FeatureNotAllowedError) as e:
        score(match_input([cand("r1", ["acc.gl"])], nationalityRequired="x"))
    assert e.value.code == "FEATURE_NOT_ALLOWED"


def test_filters_are_carried_never_scored_and_nobody_is_dropped() -> None:
    passing = cand("r1", ["acc.gl"], filters={"location": True})
    failing = cand("r2", ["acc.gl"], filters={"location": False})
    out = score(match_input([passing, failing]))
    assert len(out["results"]) == 2
    by = {r["ref"]: r for r in out["results"]}
    assert by["r1"]["composite"] == by["r2"]["composite"]
    assert by["r2"]["filters"] == {"location": False}


def test_below_threshold_is_a_label_not_an_exclusion() -> None:
    weak = cand("r1", [], sim=0.1, experienceYears=0, qualificationRank=0, languages=[])
    out = score(match_input([weak]))
    assert out["results"][0]["belowThreshold"] is True and len(out["results"]) == 1


@pytest.mark.parametrize(
    "bad",
    [
        {"weights": {**CONFIG["weights"], "semanticSimilarity": 0.5}},
        {"weights": {"requiredCoverage": 1.0}},
        {"relatedSkillCredit": 1.5},
    ],
)
def test_invalid_configuration_is_refused(bad: dict[str, Any]) -> None:
    inp = match_input([cand("r1", ["acc.gl"])])
    inp["config"] = {**CONFIG, **bad}
    with pytest.raises(FeatureNotAllowedError) as e:
        score(inp)
    assert e.value.code == "CONFIG_INVALID"


def test_malformed_values_and_duplicate_refs_are_refused() -> None:
    for c in (cand("r1", ["acc.gl"], sim="high"), cand("r1", "acc.gl")):
        with pytest.raises(FeatureNotAllowedError):
            score(match_input([c]))
    with pytest.raises(FeatureNotAllowedError):
        score(match_input([cand("r1", []), cand("r1", [])]))


class FakeCore:
    def __init__(self, inp: dict[str, Any], refuse: bool = False) -> None:
        self.inp = inp
        self.refuse = refuse
        self.put: dict[str, Any] | None = None

    def match_input(self, job_id: str) -> dict[str, Any]:
        if self.refuse:
            raise CoreRefusedError("409")
        return self.inp

    def put_match_results(self, job_id: str, body: dict[str, Any]) -> None:
        self.put = body


def run(core: FakeCore, subject: str = VACANCY):
    token = current_job_id.set(JOB)
    try:
        return build_match_vacancy(core)({"subjectId": subject})
    finally:
        current_job_id.reset(token)


def test_job_scores_and_returns_counts_and_versions_only() -> None:
    core = FakeCore(match_input([cand("r1", ["acc.gl"]), cand("r2", [], sim=0.1)]))
    out = run(core)
    assert core.put is not None and len(core.put["results"]) == 2
    assert out.result["candidates"] == 2 and out.result["outcome"] == "scored"
    assert out.versions["scorer"] == "composite-v1"
    assert out.versions["embeddingModel"] == "BAAI/bge-m3"
    assert "r1" not in str(out.result)


def test_job_failures_map_to_codes() -> None:
    with pytest.raises(StageError) as e:
        run(FakeCore(match_input([]), refuse=True))
    assert e.value.code == "MATCHING_NOT_ALLOWED"
    with pytest.raises(StageError) as e:
        run(FakeCore(match_input([])), subject="44444444-4444-4444-8444-444444444444")
    assert e.value.code == "MATCHING_NOT_ALLOWED"
    bad = cand("r1", ["acc.gl"], gender="x")
    with pytest.raises(StageError) as e:
        run(FakeCore(match_input([bad])))
    assert e.value.code == "PROTECTED_ATTRIBUTE"
    with pytest.raises(StageError) as e:
        run(FakeCore({**match_input([]), "inputFormat": "other"}))
    assert e.value.code == "INPUT_FORMAT_UNSUPPORTED"
