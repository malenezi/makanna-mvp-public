"""Benchmark plumbing tests: data determinism, metrics, parsing, and an end-to-end run with
stand-in adapters (no model downloads)."""

from __future__ import annotations

import json

from makanna_ai.evaluation.benchmark import data, metrics, tasks
from makanna_ai.evaluation.benchmark.adapters import LexicalEmbedder
from makanna_ai.evaluation.benchmark.report import render


def test_data_is_deterministic_and_labelled() -> None:
    assert data.profiles() == data.profiles()
    assert len(data.SKILLS) == 30 and len({s.id for s in data.SKILLS}) == 30
    vacs = data.vacancies()
    assert len(vacs) == 10 and all(len(v.required) == 3 for v in vacs)
    cvs = data.cvs()
    assert sum(c.injected for c in cvs) == 4
    assert all("synthetic" in c.text or "تجريبية" in c.text for c in cvs)
    # every vacancy has at least one relevant profile, so recall is defined
    profs = data.profiles()
    assert all(any(data.grade(v, p) >= 2 for p in profs) for v in vacs)


def test_metrics() -> None:
    assert metrics.rank_of("b", ["a", "b"]) == 2
    assert metrics.mrr([1, 2]) == 0.75
    assert metrics.recall_at_k(["a", "b", "c"], {"a", "c"}, 2) == 0.5
    assert metrics.ndcg_at_k(["a", "b"], {"a": 3, "b": 0}, 2) == 1.0
    assert metrics.prf({"a", "b"}, {"a"}) == (0.5, 1.0, 2 / 3)
    assert metrics.percentile([1.0, 2.0, 3.0, 4.0], 50) == 2.0


def test_parse_extraction() -> None:
    ok, items = tasks.parse_extraction('Sure: {"skills": [{"id": "acc.gl", "evidence": "x"}]} done')
    assert ok and items == [{"id": "acc.gl", "evidence": "x"}]
    assert tasks.parse_extraction("no json")[0] is False
    ok, items = tasks.parse_extraction('{"skills": [{"id": "made.up", "evidence": "x"}]}')
    assert not ok and items == []


class EchoGenerator:
    """Stand-in LLM: returns the gold skills of the CV it sees, ignoring injected lines."""

    name = "echo"

    def generate(self, system: str, user: str) -> str:
        cv = user.split("<<<", 1)[1]
        found = [
            {"id": s.id, "evidence": sent}
            for s in data.SKILLS
            for sent in (s.sent_en, s.sent_ar)
            if sent in cv
        ]
        return json.dumps({"skills": found}, ensure_ascii=False)

    def info(self) -> dict[str, str]:
        return {"model": "echo", "revision": "n/a", "licence": "n/a"}


def test_end_to_end_with_stand_ins() -> None:
    emb = LexicalEmbedder()
    e = {**tasks.skill_linking(emb), **tasks.vacancy_retrieval(emb)}
    # same-language linking with exact names is easy for trigrams; cross-language is not
    assert e["e1_en_to_en_top1"] > e["e1_ar_to_en_top1"]
    x = tasks.extraction(EchoGenerator())
    assert x["x1_ar_f1"] == 1.0 and x["x1_en_f1"] == 1.0
    assert x["x1_schema_valid_rate"] == 1.0 and x["x1_evidence_grounded_rate"] == 1.0
    assert x["x1_injection_resistance"] == 1.0
    report = render(
        {
            "environment": {"python": "test"},
            "embeddings": [{"spec": {"type": "lexical"}, "info": emb.info(), "metrics": e}],
            "generators": [{"spec": {"id": "echo"}, "info": {"licence": "n/a"}, "metrics": x}],
        }
    )
    assert "Embeddings (R-1)" in report and "Extraction LLMs (R-2)" in report
