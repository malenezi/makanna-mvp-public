"""Privacy gap 1: the pluggable NER layer and its synthetic harness (no model weights needed)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import pytest

from makanna_ai.masking import MaskingError, mask, verify
from makanna_ai.masking.ner import (
    MANIFEST,
    CombinedRecognizer,
    NerUnavailableError,
    NoRecognizer,
    SyntheticRecognizer,
    TransformersRecognizer,
    UnavailableRecognizer,
    build_recognizer,
    read_manifest,
)

# An uncommon synthetic name the rules do not know: only the NER layer can find it.
CV = "Profile\nZorvan Quillet worked as an accountant.\nSkills: payroll"


def test_without_ner_the_rules_alone_run() -> None:
    r = mask(CV, recognizer=NoRecognizer())
    assert r.ner == "none"
    assert r.report()["ner"] == "none"


def test_a_recognizer_adds_spans_and_never_removes_rule_spans() -> None:
    ner = SyntheticRecognizer(["Zorvan", "Quillet"])
    r = mask(CV + "\nEmail: z@example.test", recognizer=ner)
    assert "Zorvan" not in r.text and "Quillet" not in r.text
    assert "[PERSON_1] worked" in r.text
    assert "[EMAIL_1]" in r.text  # the rule span stays
    assert r.ner == "synthetic-ner"
    assert verify(r.text, recognizer=ner) == []


def test_ner_spans_map_back_for_evidence() -> None:
    ner = SyntheticRecognizer(["Zorvan", "Quillet"])
    r = mask(CV, recognizer=ner)
    start = r.text.index("accountant")
    a, b = r.to_source(start, start + len("accountant")) or (0, 0)
    assert CV[a:b] == "accountant"
    p = r.text.index("[PERSON_1]")
    assert r.to_source(p, p + 3) is None


def test_an_unavailable_recognizer_fails_masking_closed() -> None:
    with pytest.raises(MaskingError) as e:
        mask(CV, recognizer=UnavailableRecognizer("NER_FILE_ALTERED"))
    assert e.value.code == "DETECTOR_FAILED"
    with pytest.raises(MaskingError):
        verify(CV, recognizer=UnavailableRecognizer("NER_FILE_ALTERED"))


def _model_dir(
    tmp_path: Path, files: dict[str, bytes], manifest_files: dict[str, str] | None = None
) -> Path:
    for name, content in files.items():
        (tmp_path / name).write_bytes(content)
    manifest = {
        "model": "synthetic/test-ner",
        "revision": "0123456789abcdef0123456789abcdef01234567",
        "licence": "MIT",
        "files": {n: hashlib.sha256(c).hexdigest() for n, c in files.items()},
    }
    if manifest_files is not None:
        manifest["files"] = manifest_files
    (tmp_path / MANIFEST).write_text(json.dumps(manifest), encoding="utf-8")
    return tmp_path


def fake_pipeline(_: Path) -> Any:
    def run(chunk: str) -> list[dict[str, Any]]:
        out = []
        for word, label in (("Zorvan Quillet", "PER"), ("Example Trading", "ORG")):
            i = chunk.find(word)
            if i >= 0:
                out.append({"entity_group": label, "score": 0.9, "start": i, "end": i + len(word)})
        return out

    return run


def test_transformers_adapter_verifies_files_and_maps_labels(tmp_path: Path) -> None:
    d = _model_dir(tmp_path, {"model.safetensors": b"weights", "config.json": b"{}"})
    ner = TransformersRecognizer(d, pipeline_factory=fake_pipeline, max_chars=30)
    assert ner.name == "synthetic/test-ner@0123456789ab"
    text = "Line one\nZorvan Quillet at Example Trading"
    spans = ner.recognize(text)
    assert [text[s.start : s.end] for s in spans] == ["Zorvan Quillet"]  # ORG is not masked
    assert "Zorvan" not in mask(text, recognizer=ner).text


@pytest.mark.parametrize(
    ("setup", "code"),
    [
        ("no-manifest", "NER_MANIFEST_MISSING"),
        ("bad-digest", "NER_MANIFEST_INVALID"),
        ("pickle", "NER_UNSAFE_WEIGHTS"),
        ("missing-file", "NER_FILE_MISSING"),
        ("altered", "NER_FILE_ALTERED"),
        ("path", "NER_MANIFEST_INVALID"),
    ],
)
def test_model_files_are_refused_unless_verified(tmp_path: Path, setup: str, code: str) -> None:
    files = {"model.safetensors": b"weights"}
    if setup == "no-manifest":
        (tmp_path / "model.safetensors").write_bytes(b"weights")
    elif setup == "bad-digest":
        _model_dir(tmp_path, files, {"model.safetensors": "nothex"})
    elif setup == "pickle":
        _model_dir(tmp_path, {"pytorch_model.bin": b"pickle"})
    elif setup == "missing-file":
        _model_dir(tmp_path, files)
        (tmp_path / "model.safetensors").unlink()
    elif setup == "altered":
        _model_dir(tmp_path, files)
        (tmp_path / "model.safetensors").write_bytes(b"tampered")
    elif setup == "path":
        _model_dir(tmp_path, files, {"../model.safetensors": "0" * 64})
    with pytest.raises(NerUnavailableError) as e:
        TransformersRecognizer(tmp_path, pipeline_factory=fake_pipeline)
    assert e.value.code == code


def test_build_recognizer_fails_closed(tmp_path: Path) -> None:
    assert isinstance(build_recognizer("none", []), NoRecognizer)
    for backend, dirs, code in (
        ("transformers", [], "NER_MODEL_DIR_MISSING"),
        ("transformers", [str(tmp_path)], "NER_MANIFEST_MISSING"),
        ("spacy", [], "NER_BACKEND_UNKNOWN"),
    ):
        r = build_recognizer(backend, dirs)
        assert isinstance(r, UnavailableRecognizer) and r.code == code
        with pytest.raises(NerUnavailableError):
            r.recognize("text")


def test_combined_recognizers_mask_spans_from_every_language_model() -> None:
    both = CombinedRecognizer([SyntheticRecognizer(["Zorvan"]), SyntheticRecognizer(["زورفان"])])
    r = mask("Zorvan و زورفان", recognizer=both)
    assert "Zorvan" not in r.text and "زورفان" not in r.text
    assert both.name == "synthetic-ner+synthetic-ner"


def test_manifest_reader_records_model_licence_and_revision(tmp_path: Path) -> None:
    d = _model_dir(tmp_path, {"model.safetensors": b"w"})
    m = read_manifest(d)
    assert (m.model, m.licence) == ("synthetic/test-ner", "MIT")
