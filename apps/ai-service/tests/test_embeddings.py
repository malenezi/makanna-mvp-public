"""T-05-07 embeddings (A04): the job, the gateway path, the local model's checks.

The real model test runs when ``MAKANNA_EMBEDDING_MODEL_DIR`` points at a verified local copy of
BAAI/bge-m3 at its benchmarked revision; it is skipped otherwise.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
from typing import Any

import pytest

from makanna_ai.embeddings.local import (
    DIMENSIONS,
    EmbeddingUnavailableError,
    LocalOnnxEmbedder,
)
from makanna_ai.gateway import CostMeter, DeterministicProvider, ModelGateway
from makanna_ai.jobs.core_client import (
    CoreRefusedError,
    EmbeddingInput,
    EmbeddingSegment,
    SkillItem,
    SkillPage,
)
from makanna_ai.jobs.embed import (
    INPUT_FORMAT,
    SKILL_INPUT_FORMAT,
    build_embed,
    build_embed_skills,
    compose,
    compose_skill,
)
from makanna_ai.jobs.runner import StageError, current_job_id
from makanna_ai.masking.ner import MANIFEST
from makanna_ai.settings import Settings

JOB = "11111111-1111-4111-8111-111111111111"
SUBJECT = "22222222-2222-4222-8222-222222222222"


def gateway() -> ModelGateway:
    return ModelGateway(
        DeterministicProvider(), CostMeter(0.0, 0.0, 0.8), embedder=DeterministicProvider(dims=1024)
    )


def skills(*pairs: tuple[str, str]) -> tuple[EmbeddingSegment, ...]:
    return tuple(EmbeddingSegment("skill", ar, en) for ar, en in pairs)


class FakeCore:
    def __init__(self, source: EmbeddingInput, refuse_put: bool = False) -> None:
        self.source = source
        self.refuse_put = refuse_put
        self.put: dict[str, Any] | None = None
        self.subject = ""

    def embedding_input(self, job_id: str, subject: str) -> EmbeddingInput:
        assert job_id == JOB
        self.subject = subject
        return self.source

    def put_embedding(self, job_id: str, subject: str, body: dict[str, Any]) -> None:
        assert subject == self.subject
        if self.refuse_put:
            raise CoreRefusedError("409")
        self.put = body


def run(
    core: FakeCore,
    gw: ModelGateway | None = None,
    payload: dict[str, Any] | None = None,
    subject: str | None = None,
):
    kind = subject or ("profile" if core.source.subject_type == "candidate" else "vacancy")
    token = current_job_id.set(JOB)
    try:
        return build_embed(core, gw or gateway(), kind)(payload or {"subjectId": SUBJECT})
    finally:
        current_job_id.reset(token)


def candidate(*segments: EmbeddingSegment) -> EmbeddingInput:
    return EmbeddingInput("candidate", SUBJECT, "a" * 64, segments)


def test_a_profile_vector_goes_to_core_with_model_and_input_hash() -> None:
    core = FakeCore(candidate(*skills(("المحاسبة العامة", "General accounting"))))
    out = run(core)
    assert core.put is not None
    body = core.put
    assert body["inputHash"] == "a" * 64
    assert body["dimensions"] == DIMENSIONS == len(body["vector"])
    assert body["model"] == "lexical-trigram-v1" and body["provider"] == "deterministic"
    assert body["inputFormat"] == INPUT_FORMAT
    assert math.isclose(math.sqrt(sum(x * x for x in body["vector"])), 1.0, rel_tol=1e-4)
    # The job result carries no vector and no text.
    assert "vector" not in json.dumps(out.result) and "المحاسبة" not in json.dumps(out.result)
    assert out.versions["embeddingModel"] == "lexical-trigram-v1"


def test_skill_order_never_changes_the_vector() -> None:
    a = FakeCore(candidate(*skills(("أ", "Alpha"), ("ب", "Beta"))))
    b = FakeCore(candidate(*skills(("ب", "Beta"), ("أ", "Alpha"))))
    run(a)
    run(b)
    assert a.put and b.put and a.put["vector"] == b.put["vector"]


def test_vacancy_title_is_masked_before_embedding() -> None:
    source = EmbeddingInput(
        "vacancy",
        SUBJECT,
        "b" * 64,
        (
            EmbeddingSegment("occupation", "محاسب", "Accountant"),
            *skills(("المحاسبة العامة", "General accounting")),
            EmbeddingSegment("title", "محاسب — تواصل على 0551234567", ""),
        ),
    )
    text = compose(source, "محاسب — تواصل على [PHONE_1]")
    assert "0551234567" not in text and "Occupation: Accountant" in text
    gw = gateway()
    out = run(FakeCore(source), gw)
    assert out.result["masking"]["entities"] == {"PHONE": 1}
    assert gw.calls[-1].outcome == "ok" and gw.calls[-1].purpose == "embed_vacancy"


def test_the_gateway_refuses_an_identifier_that_slipped_into_a_label() -> None:
    source = candidate(*skills(("المحاسبة", "Accounting, contact sara@example.test")))
    gw = gateway()
    with pytest.raises(StageError) as e:
        run(FakeCore(source), gw)
    assert e.value.code == "GATEWAY_UNMASKED_PAYLOAD"
    assert gw.calls[-1].outcome == "refused:UNMASKED_PAYLOAD"


@pytest.mark.parametrize(
    ("source", "code"),
    [
        (candidate(), "NOTHING_TO_EMBED"),
        (candidate(*skills(*[(f"م{i}", f"S{i}") for i in range(121)])), "INPUT_TOO_LARGE"),
        (candidate(EmbeddingSegment("skill", "x" * 201, "")), "INPUT_TOO_LARGE"),
    ],
)
def test_inputs_are_bounded(source: EmbeddingInput, code: str) -> None:
    with pytest.raises(StageError) as e:
        run(FakeCore(source))
    assert e.value.code == code


def test_a_job_for_another_subject_or_a_refused_store_fails_closed() -> None:
    core = FakeCore(candidate(*skills(("أ", "A"))))
    with pytest.raises(StageError) as e:
        run(core, payload={"subjectId": "33333333-3333-4333-8333-333333333333"})
    assert e.value.code == "EMBEDDING_NOT_ALLOWED" and core.put is None
    with pytest.raises(StageError) as e:
        run(core, subject="vacancy")  # core reports a candidate on the vacancy route
    assert e.value.code == "EMBEDDING_NOT_ALLOWED" and core.put is None
    with pytest.raises(StageError) as e:
        run(FakeCore(candidate(*skills(("أ", "A"))), refuse_put=True))
    assert e.value.code == "EMBEDDING_NOT_ALLOWED"


def test_settings_refuse_the_stand_in_in_production_and_need_a_model_dir() -> None:
    base: dict[str, Any] = {
        "environment": "production",
        "service_secret": "s" * 32,
        "clamd_host": "clamav",
        "cost_ledger_path": "/var/lib/makanna/cost-ledger.json",
    }
    with pytest.raises(ValueError, match="stand-in is refused"):
        Settings(**base).check()
    with pytest.raises(ValueError, match="MODEL_DIR"):
        Settings(**base, embedding_provider="local-onnx").check()
    with pytest.raises(ValueError, match="must be deterministic or local-onnx"):
        Settings(embedding_provider="remote").check()
    Settings(**base, embedding_provider="local-onnx", embedding_model_dir="/m").check()


def _model_dir(tmp_path: Path, model: str, revision: str, files: dict[str, bytes]) -> Path:
    for n, c in files.items():
        (tmp_path / n).write_bytes(c)
    manifest = {
        "model": model,
        "revision": revision,
        "licence": "MIT",
        "files": {n: hashlib.sha256(c).hexdigest() for n, c in files.items()},
    }
    (tmp_path / MANIFEST).write_text(json.dumps(manifest), encoding="utf-8")
    return tmp_path


@pytest.mark.parametrize(
    ("model", "revision", "code"),
    [
        ("someone/other-model", "0" * 40, "EMBEDDING_MODEL_NOT_APPROVED"),
        ("BAAI/bge-m3", "0" * 40, "EMBEDDING_MODEL_NOT_APPROVED"),  # not the benchmarked revision
        (
            "Qwen/Qwen3-Embedding-0.6B",
            "97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3",
            "EMBEDDING_TOKENIZER_NOT_BUILT",
        ),
        ("BAAI/bge-m3", "5617a9f61b028005a4858fdac845db406aefb181", "EMBEDDING_MODEL_INVALID"),
    ],
)
def test_only_the_benchmarked_candidates_load(
    tmp_path: Path, model: str, revision: str, code: str
) -> None:
    d = _model_dir(tmp_path, model, revision, {"model.onnx": b"not a graph", "x.model": b"sp"})
    with pytest.raises(EmbeddingUnavailableError) as e:
        LocalOnnxEmbedder(d)
    assert e.value.code == code


def test_altered_model_files_are_refused(tmp_path: Path) -> None:
    d = _model_dir(
        tmp_path, "BAAI/bge-m3", "5617a9f61b028005a4858fdac845db406aefb181", {"model.onnx": b"g"}
    )
    (d / "model.onnx").write_bytes(b"tampered")
    with pytest.raises(EmbeddingUnavailableError) as e:
        LocalOnnxEmbedder(d)
    assert e.value.code == "EMBEDDING_FILE_ALTERED"


REAL = os.environ.get("MAKANNA_EMBEDDING_MODEL_DIR", "")


@pytest.mark.skipif(not REAL, reason="set MAKANNA_EMBEDDING_MODEL_DIR to a verified bge-m3 copy")
def test_real_model_links_arabic_and_english_labels_of_the_same_skill() -> None:
    model = LocalOnnxEmbedder(Path(REAL))
    gw = ModelGateway(DeterministicProvider(), CostMeter(0.0, 0.0, 0.8), embedder=model)
    texts = ["المحاسبة العامة", "General accounting", "إدارة المستودعات", "Warehouse management"]
    v = gw.embed("test", texts).value
    cos = [[sum(a * b for a, b in zip(x, y, strict=True)) for y in v] for x in v]
    assert cos[0][1] > cos[0][2] + 0.2 and cos[2][3] > cos[2][1] + 0.2
    assert gw.calls[-1].model == "BAAI/bge-m3" and gw.calls[-1].cost == 0.0


# --- reference skills (embed_skills) ----------------------------------------------------------


class FakeSkillCore:
    def __init__(self, items: int, per_page: int = 3, version: str = "dev-sample-v0") -> None:
        codes = [f"s.{i:03d}" for i in range(items)]
        self.pages = [codes[i : i + per_page] for i in range(0, items, per_page)] or [[]]
        self.version = version
        self.puts: list[tuple[int, dict[str, Any]]] = []
        self.refuse_page: int | None = None
        self.switch_version_on: int | None = None

    def skill_page(self, job_id: str, page: int) -> SkillPage:
        assert job_id == JOB
        if page == self.refuse_page:
            raise CoreRefusedError("409")
        version = "other" if page == self.switch_version_on else self.version
        items = tuple(SkillItem(c, f"مهارة {c}", f"Skill {c}") for c in self.pages[page])
        return SkillPage(
            version, page, len(self.pages), hashlib.sha256(str(page).encode()).hexdigest(), items
        )

    def put_skill_embeddings(self, job_id: str, page: int, body: dict[str, Any]) -> None:
        self.puts.append((page, body))


def run_skills(core: FakeSkillCore, gw: ModelGateway | None = None):
    token = current_job_id.set(JOB)
    try:
        return build_embed_skills(core, gw or gateway())({"subjectId": SUBJECT})
    finally:
        current_job_id.reset(token)


def test_skills_are_embedded_page_by_page_with_the_page_hash() -> None:
    core = FakeSkillCore(items=7, per_page=3)
    out = run_skills(core)
    assert [p for p, _ in core.puts] == [0, 1, 2]
    assert [len(b["items"]) for _, b in core.puts] == [3, 3, 1]
    first = core.puts[0][1]
    assert first["inputHash"] == hashlib.sha256(b"0").hexdigest()
    assert first["inputFormat"] == SKILL_INPUT_FORMAT and first["dimensions"] == 1024
    assert [i["code"] for i in first["items"]] == ["s.000", "s.001", "s.002"]
    v = first["items"][0]["vector"]
    assert len(v) == 1024 and math.isclose(math.sqrt(sum(x * x for x in v)), 1.0, abs_tol=1e-3)
    assert out.result == {
        "outcome": "embedded",
        "taxonomyVersion": "dev-sample-v0",
        "skills": 7,
        "pages": 3,
        "dimensions": 1024,
    }
    assert "vector" not in json.dumps(out.result) and "مهارة" not in json.dumps(out.result)


def test_skill_text_holds_both_labels() -> None:
    assert compose_skill(SkillItem("acc.recon", "التسويات البنكية", "Bank reconciliation")) == (
        "المهارة: التسويات البنكية\nSkill: Bank reconciliation"
    )
    assert compose_skill(SkillItem("x", "تجريبية", "")) == "المهارة: تجريبية"


def test_skill_job_stops_when_core_refuses_or_the_version_changes() -> None:
    refused = FakeSkillCore(items=6, per_page=3)
    refused.refuse_page = 1
    with pytest.raises(StageError) as e:
        run_skills(refused)
    assert e.value.code == "EMBEDDING_NOT_ALLOWED" and [p for p, _ in refused.puts] == [0]
    switched = FakeSkillCore(items=6, per_page=3)
    switched.switch_version_on = 1
    with pytest.raises(StageError) as e:
        run_skills(switched)
    assert e.value.code == "EMBEDDING_NOT_ALLOWED"
    with pytest.raises(StageError) as e:
        run_skills(FakeSkillCore(items=0))
    assert e.value.code == "NOTHING_TO_EMBED"
