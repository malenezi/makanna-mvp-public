"""Privacy gap 1: ONNX NER adapter pieces that run without weights (tokenizer, grouping, windows,
script routing, line handling), the Arabic family-name tail, and the masking evaluation set.

A last test runs the real pinned models when ``MAKANNA_NER_MODEL_DIRS`` points at verified local
copies (see docs/evidence/MS-3/ner-masking-2026-12-12.md); it is skipped otherwise.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Any

import pytest

from makanna_ai.evaluation import ner_eval
from makanna_ai.masking import mask, verify
from makanna_ai.masking.detectors import EntityType, Span
from makanna_ai.masking.ner import (
    MANIFEST,
    NerUnavailableError,
    TokenTag,
    TransformersRecognizer,
    build_recognizer,
    group_tokens,
    read_manifest,
    script_of,
    token_windows,
)
from makanna_ai.masking.wordpiece import Piece, WordPiece

VOCAB = ["[PAD]", "[UNK]", "[CLS]", "[SEP]", "Sara", "Ham", "##dan", "works", ".", "محمد", "في"]


def wp() -> WordPiece:
    return WordPiece({t: i for i, t in enumerate(VOCAB)})


# --- tokenizer ---------------------------------------------------------------------------------


def test_wordpiece_splits_words_into_longest_pieces_with_offsets() -> None:
    text = "Sara Hamdan works."
    pieces = wp().encode(text)
    assert [VOCAB[p.id] for p in pieces] == ["Sara", "Ham", "##dan", "works", "."]
    assert [text[p.start : p.end] for p in pieces] == ["Sara", "Ham", "dan", "works", "."]


def test_wordpiece_unknown_words_become_one_unk_covering_the_word() -> None:
    text = "Zorvan محمد في"
    pieces = wp().encode(text)
    assert [VOCAB[p.id] for p in pieces] == ["[UNK]", "محمد", "في"]
    assert text[pieces[0].start : pieces[0].end] == "Zorvan"


def test_wordpiece_drops_control_characters_without_splitting_the_word() -> None:
    text = "Sa‏ra works"  # a right-to-left mark inside a word
    pieces = wp().encode(text)
    assert [VOCAB[p.id] for p in pieces] == ["Sara", "works"]
    assert (pieces[0].start, pieces[0].end) == (0, 5)


def test_wordpiece_reads_a_vocabulary_file(tmp_path: Path) -> None:
    (tmp_path / "vocab.txt").write_text("\n".join(VOCAB) + "\n", encoding="utf-8")
    tok = WordPiece.from_file(tmp_path / "vocab.txt")
    assert (tok.cls, tok.sep, tok.unk) == (2, 3, 1)


def test_long_words_are_unknown() -> None:
    assert [p.id for p in wp().encode("S" * 101)] == [1]


# --- grouping and windows ----------------------------------------------------------------------


def test_group_tokens_joins_pieces_and_widens_to_whole_words() -> None:
    text = "Sara Hamdan works"
    rows = [
        TokenTag(0, 4, "B-PER", 0.9),
        TokenTag(5, 8, "I-PER", 0.8),
        TokenTag(8, 11, "O", 0.9),  # the model missed the last piece of the word
        TokenTag(12, 17, "O", 0.99),
    ]
    out = group_tokens(text, rows)
    assert len(out) == 1
    assert text[out[0]["start"] : out[0]["end"]] == "Sara Hamdan"
    assert out[0]["entity_group"] == "PER"
    assert out[0]["score"] == pytest.approx(0.85)


def test_group_tokens_keep_hyphenated_names_whole() -> None:
    text = "Kevin Al-Dossary delivered"
    rows = [
        TokenTag(0, 5, "B-PER", 0.9),
        TokenTag(6, 8, "I-PER", 0.9),
        TokenTag(9, 16, "I-PER", 0.9),
    ]
    out = group_tokens(text, rows)
    assert [text[e["start"] : e["end"]] for e in out] == ["Kevin Al-Dossary"]


def test_group_tokens_starts_a_new_entity_at_a_b_tag_on_a_new_word() -> None:
    text = "Sara Huda"
    rows = [TokenTag(0, 4, "B-PER", 0.9), TokenTag(5, 9, "B-PER", 0.9)]
    assert [(e["start"], e["end"]) for e in group_tokens(text, rows)] == [(0, 4), (5, 9)]


def test_token_windows_overlap_and_cover_everything() -> None:
    pieces = [Piece(4, i, i + 1) for i in range(1200)]
    windows = token_windows(pieces, size=510, overlap=32)
    assert all(len(w) <= 510 for w in windows)
    assert {p.start for w in windows for p in w} == set(range(1200))
    assert windows[1][0].start == 510 - 32
    assert token_windows([]) == []


def test_script_of() -> None:
    assert script_of("غدير القحطاني") == "arabic"
    assert script_of("Priya Nair") == "latin"
    assert script_of("1234") == "other"


# --- adapter: manifest script, lines, Arabic tail ------------------------------------------------


def _model_dir(tmp_path: Path, script: str | None) -> Path:
    files = {"model.onnx": b"graph", "vocab.txt": b"[UNK]\n", "config.json": b"{}"}
    for name, content in files.items():
        (tmp_path / name).write_bytes(content)
    manifest: dict[str, Any] = {
        "model": "synthetic/onnx-ner",
        "revision": "0123456789abcdef0123456789abcdef01234567",
        "licence": "MIT",
        "files": {n: hashlib.sha256(c).hexdigest() for n, c in files.items()},
    }
    if script is not None:
        manifest["script"] = script
    (tmp_path / MANIFEST).write_text(json.dumps(manifest), encoding="utf-8")
    return tmp_path


def tag_everything_capitalised_or_arabic(_: Path) -> Any:
    """Tags every word as a person, the way a model run on a script it does not know misfires."""

    def run(chunk: str) -> list[dict[str, Any]]:
        out = []
        pos = 0
        for word in chunk.split(" "):
            if word and (word[0].isupper() or "؀" <= word[0] <= "ۿ"):
                out.append(
                    {"entity_group": "PER", "score": 0.9, "start": pos, "end": pos + len(word)}
                )
            pos += len(word) + 1
        return out

    return run


def test_a_model_keeps_only_spans_in_its_own_script(tmp_path: Path) -> None:
    arabic = TransformersRecognizer(
        _model_dir(tmp_path, "arabic"), pipeline_factory=tag_everything_capitalised_or_arabic
    )
    text = "Python غدير"
    assert [text[s.start : s.end] for s in arabic.recognize(text)] == ["غدير"]
    assert read_manifest(tmp_path).script == "arabic"


def test_manifest_without_script_keeps_every_span(tmp_path: Path) -> None:
    any_script = TransformersRecognizer(
        _model_dir(tmp_path, None), pipeline_factory=tag_everything_capitalised_or_arabic
    )
    assert len(any_script.recognize("Python غدير")) == 2


def test_an_unknown_script_is_refused(tmp_path: Path) -> None:
    with pytest.raises(NerUnavailableError) as e:
        read_manifest(_model_dir(tmp_path, "cyrillic"))
    assert e.value.code == "NER_MANIFEST_INVALID"


def test_the_model_runs_line_by_line_with_offsets_in_the_whole_text(tmp_path: Path) -> None:
    seen: list[str] = []

    def factory(_: Path) -> Any:
        def run(chunk: str) -> list[dict[str, Any]]:
            seen.append(chunk)
            i = chunk.find("Leila Santos")
            return (
                [] if i < 0 else [{"entity_group": "PER", "score": 0.9, "start": i, "end": i + 12}]
            )

        return run

    ner = TransformersRecognizer(_model_dir(tmp_path, "latin"), pipeline_factory=factory)
    text = "Leila Santos\n\nSoftware developer"
    spans = ner.recognize(text)
    assert seen == ["Leila Santos", "Software developer"]
    assert [text[s.start : s.end] for s in spans] == ["Leila Santos"]


class GivenNameOnly:
    name = "given-only"

    def recognize(self, text: str) -> list[Span]:
        i = text.find("رتاج")
        return [] if i < 0 else [Span(i, i + 4, EntityType.PERSON)]


def test_an_arabic_family_name_after_a_model_found_given_name_is_masked_too() -> None:
    r = mask("رتاج الحربي\nمطور برمجيات", recognizer=GivenNameOnly())
    assert "الحربي" not in r.text
    assert "مطور برمجيات" in r.text


class TagsPlaceholders:
    name = "tags-placeholders"

    def recognize(self, text: str) -> list[Span]:
        i = text.find("PERSON")
        return [] if i < 0 else [Span(i, i + 6, EntityType.PERSON)]


def test_model_spans_inside_placeholders_are_ignored_so_masking_stays_idempotent() -> None:
    text = "Mr. [PERSON_1] can confirm my work at the Riyadh branch."
    assert verify(text, recognizer=TagsPlaceholders()) == []
    assert mask(text, recognizer=TagsPlaceholders()).text == text


def test_onnx_backend_is_known_and_fails_closed_without_files(tmp_path: Path) -> None:
    r = build_recognizer("onnx", [str(tmp_path)])
    with pytest.raises(NerUnavailableError) as e:
        r.recognize("x")
    assert e.value.code == "NER_MANIFEST_MISSING"


# --- evaluation set ----------------------------------------------------------------------------


def test_eval_names_are_outside_the_rules_lists_and_rules_alone_miss_them() -> None:
    items = ner_eval.cases(per_lang=12, negatives=5)
    assert {c.lang for c in items} == {"ar", "en"}
    result = ner_eval.evaluate(None, items)
    for lang in ("ar", "en"):
        assert result["by_lang"][lang]["name_recall"] == 0.0
        assert result["by_lang"][lang]["skill_preservation"] == 1.0
        assert result["by_lang"][lang]["false_person_rate"] == 0.0


def test_eval_counts_names_a_recognizer_finds() -> None:
    items = ner_eval.cases(per_lang=12, negatives=5)

    class Oracle:
        name = "oracle"

        def recognize(self, text: str) -> list[Span]:
            return [Span(*c.name, EntityType.PERSON) for c in items if c.text == text and c.name]

    result = ner_eval.evaluate(Oracle(), items)
    assert result["by_lang"]["ar"]["name_recall"] == 1.0
    assert result["by_lang"]["en"]["name_recall"] == 1.0


# --- real models (optional) --------------------------------------------------------------------

REAL = os.environ.get("MAKANNA_NER_MODEL_DIRS", "")


@pytest.mark.skipif(not REAL, reason="set MAKANNA_NER_MODEL_DIRS to verified local model copies")
def test_real_models_mask_names_without_cues_and_keep_skills() -> None:
    ner = build_recognizer("onnx", REAL.split(","))
    ar = mask("عملت تحت إشراف غدير القحطاني في قسم المالية.", recognizer=ner).text
    en = mask("Collaborated with Priya Nair on a Python data pipeline.", recognizer=ner).text
    assert "غدير" not in ar and "القحطاني" not in ar and "المالية" in ar
    assert "Priya" not in en and "Nair" not in en and "Python" in en


@pytest.mark.skipif(not REAL, reason="set MAKANNA_NER_MODEL_DIRS to verified local model copies")
def test_real_models_keep_the_masking_set_at_100_percent() -> None:
    ner = build_recognizer("onnx", REAL.split(","))
    path = Path(__file__).resolve().parents[1] / "fixtures" / "masking" / "test-set-v2.json"
    failed = []
    for c in json.loads(path.read_text(encoding="utf-8"))["cases"]:
        r = mask(c["text"], recognizer=ner)
        leaked = any(p["value"] in r.text for p in c["pii"])
        lost = any(k not in r.text for k in c["keep"])
        again = mask(r.text, recognizer=ner).text != r.text
        if leaked or lost or again or verify(r.text, recognizer=ner):
            failed.append(c["id"])
    assert failed == []
