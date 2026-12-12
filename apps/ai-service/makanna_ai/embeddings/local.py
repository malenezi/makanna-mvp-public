"""Local embedding model (A04, T-05-07): an ONNX sentence-embedding model run in-process on the CPU.

The model is one of the two Gate 1 candidates at its benchmarked revision (OD-05 decides which, and
until then the deterministic stand-in stays the default). Files come from a local, read-only
directory checked against a SHA-256 manifest (``makanna-ner-manifest.json`` format, shared with the
NER layer); nothing is downloaded at run time and no text leaves the process. Any missing,
altered or unexpected file refuses to build the provider.

It is used only through the model gateway, like every model call: the gateway re-runs the masking
verifier, records the call without text and applies the cost caps (a local model costs nothing).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from makanna_ai.masking.ner import NerUnavailableError, read_manifest, verify_files

# Benchmarked revisions (docs/ai/model-benchmark-report.md). Anything else is refused.
APPROVED_EMBEDDING_MODELS = {
    ("BAAI/bge-m3", "5617a9f61b028005a4858fdac845db406aefb181"): "xlmr-sentencepiece",
    ("Qwen/Qwen3-Embedding-0.6B", "97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3"): "qwen-bpe",
}
# Both candidates produce 1024 dimensions, the size of the vector columns in core.
DIMENSIONS = 1024
MAX_TOKENS = 512
BATCH = 8


class EmbeddingUnavailableError(RuntimeError):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


class XlmrTokenizer:
    """XLM-RoBERTa ids from the SentencePiece model: SentencePiece ids shifted by one (the fairseq
    offset), the unknown piece mapped to ``<unk>`` (3), framed by ``<s>`` and ``</s>``."""

    bos, pad, eos, unk = 0, 1, 2, 3

    def __init__(self, model_file: Path) -> None:
        import sentencepiece as spm  # type: ignore[import-untyped,unused-ignore]

        self._sp = spm.SentencePieceProcessor(model_file=str(model_file))

    def encode(self, text: str) -> list[int]:
        # Surrounding white space is dropped (the reference adds a lone "▁" for a trailing space).
        ids = [self.unk if i == 0 else i + 1 for i in self._sp.encode(text.strip())]
        return [self.bos, *ids[: MAX_TOKENS - 2], self.eos]


@dataclass
class LocalOnnxEmbedder:
    """Gateway embedding provider for a verified local model directory."""

    model_dir: Path
    name: str = "local-onnx"
    model: str = ""
    model_version: str = ""
    no_training: bool = True  # nothing leaves the process
    in_kingdom: bool = True  # runs where the service runs (in-Kingdom hosting)
    cost_per_1k_chars: float = 0.0
    dims: int = DIMENSIONS
    _session: Any = field(default=None, repr=False)
    _tokenizer: Any = field(default=None, repr=False)

    def __post_init__(self) -> None:
        try:
            manifest = read_manifest(self.model_dir)
            verify_files(self.model_dir, manifest)
        except NerUnavailableError as e:
            raise EmbeddingUnavailableError(e.code.replace("NER_", "EMBEDDING_")) from None
        kind = APPROVED_EMBEDDING_MODELS.get((manifest.model, manifest.revision))
        if kind is None:
            raise EmbeddingUnavailableError("EMBEDDING_MODEL_NOT_APPROVED")
        if kind != "xlmr-sentencepiece":
            # Qwen3 needs its byte-level BPE tokenizer and an ONNX export: not built yet.
            raise EmbeddingUnavailableError("EMBEDDING_TOKENIZER_NOT_BUILT")
        self.model = manifest.model
        self.model_version = manifest.revision
        try:
            import onnxruntime as ort  # type: ignore[import-untyped,unused-ignore]

            self._tokenizer = XlmrTokenizer(self.model_dir / "sentencepiece.bpe.model")
            options = ort.SessionOptions()
            options.intra_op_num_threads = 2
            self._session = ort.InferenceSession(
                str(self.model_dir / "model.onnx"), options, providers=["CPUExecutionProvider"]
            )
        except ImportError:
            raise EmbeddingUnavailableError("EMBEDDING_LIBRARY_MISSING") from None
        except (OSError, RuntimeError, ValueError):
            raise EmbeddingUnavailableError("EMBEDDING_MODEL_INVALID") from None
        outputs = {o.name: o.shape for o in self._session.get_outputs()}
        if outputs.get("sentence_embedding", [None, None])[-1] != DIMENSIONS:
            raise EmbeddingUnavailableError("EMBEDDING_MODEL_INVALID")

    def embed(self, texts: list[str]) -> list[list[float]]:  # pragma: no cover - needs weights
        import numpy as np

        out: list[list[float]] = []
        for start in range(0, len(texts), BATCH):
            rows = [self._tokenizer.encode(t) for t in texts[start : start + BATCH]]
            width = max(len(r) for r in rows)
            ids = np.full((len(rows), width), XlmrTokenizer.pad, dtype=np.int64)
            mask = np.zeros((len(rows), width), dtype=np.int64)
            for i, r in enumerate(rows):
                ids[i, : len(r)] = r
                mask[i, : len(r)] = 1
            (vectors,) = self._session.run(
                ["sentence_embedding"], {"input_ids": ids, "attention_mask": mask}
            )
            for v in vectors:
                out.append(normalize([float(x) for x in v]))
        return out

    def generate(self, system: str, user: str) -> str:
        raise EmbeddingUnavailableError("EMBEDDING_PROVIDER_CANNOT_GENERATE")


def normalize(v: list[float]) -> list[float]:
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]
