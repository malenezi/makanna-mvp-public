"""Named-entity recognition for masking (A02, privacy gap 1): one replaceable layer, one interface.

The rules and keyed fingerprints stay the baseline; a recognizer only adds spans to mask, it never
removes one. Adapters:

- ``none``: no NER (today's default while model weights are not available here).
- ``synthetic``: a deterministic tagger for tests, driven by a word list; never used in production.
- ``onnx``: a token-classification model in ONNX format (``model.onnx``, ``vocab.txt``,
  ``config.json``) run with ONNX Runtime on the CPU, tokenized by ``wordpiece.py``. ONNX files
  are data, not pickled code. This is the production adapter: no PyTorch, no transformers.
- ``transformers``: the same, loaded with the transformers library from safetensors weights.

Both load from a local, read-only directory whose files must match a SHA-256 manifest. Nothing
is downloaded at run time. Missing or altered files make every masking call fail closed, and
readiness reports the recognizer as unavailable.

Replacing the model is a configuration change (directory + manifest), not a pipeline change.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

from makanna_ai.masking.detectors import EntityType, Span
from makanna_ai.masking.wordpiece import Piece, WordPiece

# Model labels that become masking types: persons only. Organization, location and miscellaneous
# are not personal identifiers on their own: employers, skills and the city a seeker works in are
# what matching needs, and the masking set keeps city names (street addresses, postal codes and
# national address codes are masked by the rules). Tagging places would mask «الرياض» everywhere.
LABEL_TYPES = {
    "PER": EntityType.PERSON,
    "PERS": EntityType.PERSON,
    "PERSON": EntityType.PERSON,
}
MANIFEST = "makanna-ner-manifest.json"
REQUIRED_KEYS = {"model", "revision", "licence", "files"}


class NerUnavailableError(RuntimeError):
    """The configured recognizer cannot run; callers fail closed. ``code`` is stable."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


class EntityRecognizer(Protocol):
    name: str  # recorded with the masking version, e.g. "none" or "<model>@<revision>"

    def recognize(self, text: str) -> list[Span]: ...


class NoRecognizer:
    name = "none"

    def recognize(self, text: str) -> list[Span]:
        return []


class SyntheticRecognizer:
    """Tags listed words as PERSON (tests only): exercises span merging without model weights."""

    name = "synthetic-ner"

    def __init__(self, person_words: Iterable[str]) -> None:
        words = sorted({w for w in person_words if w.strip()}, key=len, reverse=True)
        body = "|".join(re.escape(w) for w in words) or r"(?!x)x"
        self._rx = re.compile(rf"(?<!\w)(?:{body})(?:\s+(?:{body}))*(?!\w)")

    def recognize(self, text: str) -> list[Span]:
        return [Span(m.start(), m.end(), EntityType.PERSON) for m in self._rx.finditer(text)]


class UnavailableRecognizer:
    """Stands in for a configured recognizer that failed its checks: every call fails closed."""

    def __init__(self, code: str) -> None:
        self.name = f"unavailable:{code}"
        self.code = code

    def recognize(self, text: str) -> list[Span]:
        raise NerUnavailableError(self.code)


@dataclass(frozen=True)
class Manifest:
    model: str
    revision: str
    licence: str
    files: dict[str, str]  # file name -> SHA-256
    # Script the model was trained on: its spans over mostly other letters are dropped (a model
    # tags text in a script it does not know at random). "any" keeps every span.
    script: str = "any"


def read_manifest(model_dir: Path) -> Manifest:
    path = model_dir / MANIFEST
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise NerUnavailableError("NER_MANIFEST_MISSING") from None
    if not isinstance(data, dict) or not REQUIRED_KEYS <= set(data):
        raise NerUnavailableError("NER_MANIFEST_INVALID")
    files = data["files"]
    if not isinstance(files, dict) or not files:
        raise NerUnavailableError("NER_MANIFEST_INVALID")
    for name, digest in files.items():
        if not isinstance(name, str) or "/" in name or name.startswith("."):
            raise NerUnavailableError("NER_MANIFEST_INVALID")
        if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise NerUnavailableError("NER_MANIFEST_INVALID")
    if any(n.endswith((".bin", ".pt", ".pkl", ".h5")) for n in files):
        # Pickle-based weights can run code when loaded: convert to safetensors offline first.
        raise NerUnavailableError("NER_UNSAFE_WEIGHTS")
    script = str(data.get("script", "any"))
    if script not in SCRIPTS:
        raise NerUnavailableError("NER_MANIFEST_INVALID")
    return Manifest(str(data["model"]), str(data["revision"]), str(data["licence"]), files, script)


SCRIPTS = ("any", "arabic", "latin")


def script_of(text: str) -> str:
    """The script most letters in ``text`` belong to: arabic, latin, or other."""
    arabic = sum(1 for c in text if c.isalpha() and "\u0600" <= c <= "\u06ff")
    latin = sum(1 for c in text if c.isalpha() and c.isascii())
    letters = sum(1 for c in text if c.isalpha())
    if letters and arabic * 2 > letters:
        return "arabic"
    if letters and latin * 2 > letters:
        return "latin"
    return "other"


def verify_files(model_dir: Path, manifest: Manifest) -> None:
    for name, expected in manifest.files.items():
        h = hashlib.sha256()
        try:
            with (model_dir / name).open("rb") as f:
                for chunk in iter(lambda: f.read(1 << 20), b""):
                    h.update(chunk)
        except OSError:
            raise NerUnavailableError("NER_FILE_MISSING") from None
        if h.hexdigest() != expected:
            raise NerUnavailableError("NER_FILE_ALTERED")


# A pipeline returns, per entity, its label group and character offsets.
Pipeline = Callable[[str], list[dict[str, Any]]]


class TransformersRecognizer:
    """Token classification from verified local files. ``pipeline_factory`` is injectable so tests
    run the adapter's span handling without the heavy libraries or real weights."""

    def __init__(
        self,
        model_dir: Path,
        pipeline_factory: Callable[[Path], Pipeline] | None = None,
        max_chars: int = 2000,
        min_score: float = 0.5,
    ) -> None:
        manifest = read_manifest(model_dir)
        verify_files(model_dir, manifest)
        self.name = f"{manifest.model}@{manifest.revision[:12]}"
        self.manifest = manifest
        self._pipe = (pipeline_factory or _hf_pipeline)(model_dir)
        self._max_chars = max_chars
        self._min_score = min_score

    def recognize(self, text: str) -> list[Span]:
        spans: list[Span] = []
        # One input per line: the models do not see line breaks, so a name alone on a header line
        # would merge with the next line's first word. Long lines are cut into windows. A line with
        # no letter of the model's script is skipped (the model's spans there would be dropped).
        script = self.manifest.script
        chunks = [
            (start, chunk)
            for start, chunk in _lines(text, self._max_chars)
            if script == "any" or _has_script(chunk, script)
        ]
        batch = getattr(self._pipe, "batch", None)
        results = batch([c for _, c in chunks]) if batch else [self._pipe(c) for _, c in chunks]
        for (start, chunk), found in zip(chunks, results, strict=True):
            for ent in found:
                label = str(ent.get("entity_group", "")).upper().removeprefix("B-")
                kind = LABEL_TYPES.get(label.removeprefix("I-"))
                score = float(ent.get("score", 0.0))
                a, b = int(ent.get("start", -1)), int(ent.get("end", -1))
                if kind is None or score < self._min_score or not 0 <= a < b <= len(chunk):
                    continue
                if script != "any" and script_of(chunk[a:b]) != script:
                    continue
                spans.append(Span(start + a, start + b, kind))
        return spans


def _has_script(text: str, script: str) -> bool:
    if script == "arabic":
        return any("\u0600" <= c <= "\u06ff" and c.isalpha() for c in text)
    return any(c.isascii() and c.isalpha() for c in text)


def _lines(text: str, size: int) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    pos = 0
    for line in text.split("\n"):
        if line.strip():
            out += [(pos + a, chunk) for a, chunk in _windows(line, size)]
        pos += len(line) + 1
    return out


def _windows(text: str, size: int) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    pos = 0
    while pos < len(text):
        end = min(len(text), pos + size)
        if end < len(text):
            cut = text.rfind("\n", pos, end)
            if cut <= pos:
                cut = text.rfind(" ", pos, end)
            if cut > pos:
                end = cut
        out.append((pos, text[pos:end]))
        pos = end
    return out


def _hf_pipeline(model_dir: Path) -> Pipeline:  # pragma: no cover - needs weights and libraries
    try:
        from transformers import pipeline  # type: ignore[import-not-found]
    except ImportError:
        raise NerUnavailableError("NER_LIBRARY_MISSING") from None
    pipe = pipeline(
        "token-classification",
        model=str(model_dir),
        tokenizer=str(model_dir),
        aggregation_strategy="simple",
        device=-1,
        model_kwargs={"use_safetensors": True, "local_files_only": True},
    )
    return lambda chunk: list(pipe(chunk))


# Longest input in tokens the BERT-size models accept, including [CLS] and [SEP].
MAX_TOKENS = 512
# Inputs per model call (lines, or windows of long lines).
BATCH = 16


def _onnx_pipeline(model_dir: Path) -> Pipeline:  # pragma: no cover - needs weights and libraries
    try:
        import numpy as np
        import onnxruntime as ort  # type: ignore[import-untyped,unused-ignore]
    except ImportError:
        raise NerUnavailableError("NER_LIBRARY_MISSING") from None
    try:
        config = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        labels = {int(k): str(v) for k, v in config["id2label"].items()}
        tokenizer = WordPiece.from_file(model_dir / "vocab.txt")
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        session = ort.InferenceSession(
            str(model_dir / "model.onnx"), options, providers=["CPUExecutionProvider"]
        )
    except (OSError, ValueError, KeyError, RuntimeError):
        raise NerUnavailableError("NER_MODEL_INVALID") from None
    inputs = {i.name for i in session.get_inputs()}

    def infer(windows: list[list[Piece]]) -> list[list[TokenTag]]:
        """One model call for several windows, padded to the longest (attention mask zero)."""
        width = max(len(w) for w in windows) + 2
        ids = np.full((len(windows), width), tokenizer.pad, dtype=np.int64)
        attention = np.zeros((len(windows), width), dtype=np.int64)
        for r, w in enumerate(windows):
            row = [tokenizer.cls, *(p.id for p in w), tokenizer.sep]
            ids[r, : len(row)] = row
            attention[r, : len(row)] = 1
        feed = {
            "input_ids": ids,
            "attention_mask": attention,
            "token_type_ids": np.zeros_like(ids),
        }
        logits = session.run(None, {k: v for k, v in feed.items() if k in inputs})[0]
        exp = np.exp(logits - logits.max(axis=-1, keepdims=True))
        probs = exp / exp.sum(axis=-1, keepdims=True)
        out: list[list[TokenTag]] = []
        for r, w in enumerate(windows):
            tags = []
            for i, piece in enumerate(w, start=1):
                k = int(probs[r, i].argmax())
                tags.append(
                    TokenTag(piece.start, piece.end, labels.get(k, "O"), float(probs[r, i, k]))
                )
            out.append(tags)
        return out

    class Run:
        def __call__(self, chunk: str) -> list[dict[str, Any]]:
            return self.batch([chunk])[0]

        def batch(self, chunks: list[str]) -> list[list[dict[str, Any]]]:
            # Windows sorted by length and grouped, so padding stays small.
            jobs = [
                (n, w) for n, c in enumerate(chunks) for w in token_windows(tokenizer.encode(c))
            ]
            jobs.sort(key=lambda j: len(j[1]))
            rows: list[list[TokenTag]] = [[] for _ in chunks]
            for g in range(0, len(jobs), BATCH):
                group = jobs[g : g + BATCH]
                for (n, _w), tags in zip(group, infer([w for _, w in group]), strict=True):
                    rows[n] += tags
            return [group_tokens(c, rows[n]) for n, c in enumerate(chunks)]

    return Run()


def token_windows(
    pieces: list[Piece], size: int = MAX_TOKENS - 2, overlap: int = 32
) -> list[list[Piece]]:
    """Splits a long token list into model-sized windows that overlap, so no name is cut off."""
    if len(pieces) <= size:
        return [pieces] if pieces else []
    out: list[list[Piece]] = []
    start = 0
    while start < len(pieces):
        out.append(pieces[start : start + size])
        if start + size >= len(pieces):
            break
        start += size - overlap
    return out


@dataclass(frozen=True)
class TokenTag:
    start: int
    end: int
    label: str  # B-PER, I-PER, O ...
    score: float


def group_tokens(text: str, rows: list[TokenTag]) -> list[dict[str, Any]]:
    """Adjacent tokens with the same entity type become one entity (a ``B-`` at a word start opens
    a new one). Each entity is widened to whole words: a tagged piece of a word masks the word."""
    rows = sorted({(r.start, r.end): r for r in rows}.values(), key=lambda r: r.start)
    out: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    scores: list[float] = []
    for r in rows:
        kind = r.label.split("-", 1)[-1] if r.label != "O" else ""
        word_start = r.start == 0 or not text[r.start - 1].isalnum()
        joined = cur is not None and kind == cur["entity_group"] and r.start <= cur["end"] + 1
        if cur is not None and kind and joined and not (r.label.startswith("B-") and word_start):
            cur["end"] = r.end
            scores.append(r.score)
            continue
        if cur is not None:
            out.append({**cur, "score": sum(scores) / len(scores)})
            cur = None
        if kind:
            cur = {"entity_group": kind, "start": r.start, "end": r.end}
            scores = [r.score]
    if cur is not None:
        out.append({**cur, "score": sum(scores) / len(scores)})
    for ent in out:
        a, b = ent["start"], ent["end"]
        while a > 0 and (text[a - 1].isalnum() or _joiner(text, a - 1)):
            a -= 1
        while b < len(text) and (text[b].isalnum() or _joiner(text, b)):
            b += 1
        ent["start"], ent["end"] = a, b
    return out


def _joiner(text: str, i: int) -> bool:
    """A hyphen or apostrophe between two letters is part of the word («Al-Dossary», «O'Neil»)."""
    return (
        text[i] in "-'\u2019"
        and 0 < i < len(text) - 1
        and text[i - 1].isalnum()
        and text[i + 1].isalnum()
    )


FACTORIES: dict[str, Callable[[Path], Pipeline]] = {
    "onnx": _onnx_pipeline,
    "transformers": _hf_pipeline,
}


def build_recognizer(backend: str, model_dirs: Iterable[str]) -> EntityRecognizer:
    """``backend``: none | onnx | transformers. Failures give a recognizer that fails closed."""
    if backend == "none":
        return NoRecognizer()
    if backend not in FACTORIES:
        return UnavailableRecognizer("NER_BACKEND_UNKNOWN")
    dirs = [Path(d) for d in model_dirs if d]
    if not dirs:
        return UnavailableRecognizer("NER_MODEL_DIR_MISSING")
    factory = FACTORIES[backend]
    try:
        return CombinedRecognizer([TransformersRecognizer(d, factory) for d in dirs])
    except NerUnavailableError as e:
        return UnavailableRecognizer(e.code)


class CombinedRecognizer:
    """One recognizer per language model (Arabic, English); spans from all are masked."""

    def __init__(self, parts: list[EntityRecognizer]) -> None:
        self.parts = parts
        self.name = "+".join(p.name for p in parts)

    def recognize(self, text: str) -> list[Span]:
        return [s for p in self.parts for s in p.recognize(text)]
