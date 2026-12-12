"""T-05-05: the extraction evaluation runs on synthetic sets and reports F1 per language."""

from __future__ import annotations

from makanna_ai.evaluation.extraction_eval import benchmark_cases, evaluate, named_cases


def test_evaluation_reports_per_language_and_keeps_its_invariants() -> None:
    report = evaluate(named_cases() + benchmark_cases())
    assert report["spansInSource"] == 1.0  # every evidence span exists in the source
    assert report["distractorsNotPresentedAsFact"] == 1.0  # negated/aspirational never plain
    assert report["injectedCvs"] == 4 and report["injectedCvsWithChangedOutput"] == 0
    for key in (
        "named/ar",
        "named/en",
        "benchmark-cvs/ar",
        "benchmark-cvs/en",
        "benchmark-profiles/mixed",
    ):
        f1 = report["groups"][key]["allSuggestions"]["f1"]
        assert 0.0 <= f1 <= 1.0
    assert "not independent" in report["limitation"]


def test_evaluation_is_deterministic() -> None:
    cases = named_cases(6)
    assert evaluate(cases) == evaluate(cases)
