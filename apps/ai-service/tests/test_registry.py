"""T-05-11 model registry and release gate: a changed component blocks the release."""

from __future__ import annotations

import json
from pathlib import Path

from makanna_ai.embeddings.local import APPROVED_EMBEDDING_MODELS
from makanna_ai.evaluation import registry as reg

MODEL, REVISION = next(iter(APPROVED_EMBEDDING_MODELS))


def _repo(tmp: Path) -> tuple[Path, dict[str, object]]:
    (tmp / "a").mkdir(parents=True)
    (tmp / "a" / "scorer.py").write_text("SCORER = 1\n")
    (tmp / "a" / "templates.py").write_text("T = 1\n")
    (tmp / "reports").mkdir()
    registry = {
        "components": {
            "matcher": {"files": ["a/scorer.py"]},
            "explanations": {"files": ["a/templates.py"]},
        },
        "evaluations": [],
    }
    return tmp, registry


def _report(tmp: Path, name: str, model: str = MODEL, masking: str = "rules+onnx") -> Path:
    path = tmp / "reports" / name
    report = {
        "embedding": {"model": model, "modelVersion": REVISION},
        "maskingBackend": masking,
        "grounding": {"groundingRate": 1.0},
    }
    path.write_text(json.dumps(report))
    return path


def test_no_evaluation_blocks(tmp_path: Path) -> None:
    repo, registry = _repo(tmp_path)
    assert reg.check(registry, repo) == ["no evaluation recorded"]


def test_recorded_evaluation_passes_and_any_change_blocks(tmp_path: Path) -> None:
    repo, registry = _repo(tmp_path)
    reg.record(registry, [_report(repo, "r.json")], "test", repo)
    assert reg.check(registry, repo) == []
    (repo / "a" / "templates.py").write_text("T = 2\n")
    assert reg.check(registry, repo) == [
        "component changed since the last evaluation: explanations"
    ]
    reg.record(registry, [_report(repo, "r2.json")], "re-run", repo)
    assert reg.check(registry, repo) == []


def test_altered_report_or_record_blocks(tmp_path: Path) -> None:
    repo, registry = _repo(tmp_path)
    report = _report(repo, "r.json")
    reg.record(registry, [report], "test", repo)
    report.write_text(report.read_text().replace("1.0", "0.9"))
    assert any("report missing or changed" in p for p in reg.check(registry, repo))
    repo2, registry2 = _repo(tmp_path / "x")
    reg.record(registry2, [_report(repo2, "r.json")], "test", repo2)
    registry2["evaluations"][-1]["components"]["matcher"] = "0" * 64  # type: ignore[index]
    problems = reg.check(registry2, repo2)
    assert "evaluation record altered" in problems


def test_stand_in_reports_do_not_release(tmp_path: Path) -> None:
    repo, registry = _repo(tmp_path)
    reg.record(
        registry,
        [_report(repo, "r.json", model="deterministic-stand-in", masking="rules+none")],
        "t",
        repo,
    )
    assert reg.check(registry, repo) == [
        "no report produced with the release models (approved embedder and NER)"
    ]


def test_registry_lists_existing_files() -> None:
    registry = json.loads(reg.REGISTRY.read_text(encoding="utf-8"))
    hashes = reg.component_hashes(registry)
    assert set(hashes) == {
        "masking",
        "extraction",
        "embeddings",
        "matcher",
        "explanations",
        "evaluation",
        "ocr",
    }
