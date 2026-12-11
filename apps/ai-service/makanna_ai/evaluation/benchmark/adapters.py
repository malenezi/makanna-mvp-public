"""Model adapters. Each role has a small protocol so models can be swapped or added later.

Heavy libraries (torch, sentence-transformers, transformers, huggingface_hub) are imported
lazily, so the service and its unit tests never need them. Install them only for a benchmark
run (``benchmark/requirements-bench.txt``).
"""

from __future__ import annotations

import hashlib
import importlib
import math
import re
import time
from dataclasses import dataclass
from typing import Any, Literal, Protocol

Kind = Literal["query", "doc"]


class Embedder(Protocol):
    name: str

    def encode(self, texts: list[str], kind: Kind) -> list[list[float]]: ...

    def info(self) -> dict[str, str]: ...


class Generator(Protocol):
    name: str

    def generate(self, system: str, user: str) -> str: ...

    def info(self) -> dict[str, str]: ...


def _lib(name: str) -> Any:
    return importlib.import_module(name)


def _normalize_ar(text: str) -> str:
    text = re.sub("[ً-ْـ]", "", text)  # tashkeel and tatweel
    text = re.sub("[إأآ]", "ا", text)
    return text.replace("ى", "ي").replace("ة", "ه").lower()


@dataclass
class LexicalEmbedder:
    """Baseline without a model: hashed character trigrams. Shows what a model must beat."""

    name: str = "lexical-trigram-baseline"
    dims: int = 1024

    def encode(self, texts: list[str], kind: Kind) -> list[list[float]]:
        out = []
        for t in texts:
            v = [0.0] * self.dims
            s = f"  {_normalize_ar(t)}  "
            for i in range(len(s) - 2):
                h = int(hashlib.blake2b(s[i : i + 3].encode(), digest_size=4).hexdigest(), 16)
                v[h % self.dims] += 1.0
            norm = math.sqrt(sum(x * x for x in v)) or 1.0
            out.append([x / norm for x in v])
        return out

    def info(self) -> dict[str, str]:
        return {"model": self.name, "revision": "n/a", "licence": "n/a (no model)"}


def _revision(model_id: str, pinned: str | None) -> str:
    if pinned:
        return pinned
    try:
        return str(_lib("huggingface_hub").model_info(model_id).sha)
    except Exception:  # noqa: BLE001 - informational only
        return "unknown"


@dataclass
class SentenceTransformerEmbedder:
    """Any sentence-transformers model. Prefixes follow each model card."""

    model_id: str
    licence: str
    query_prefix: str = ""
    doc_prefix: str = ""
    revision: str | None = None

    def __post_init__(self) -> None:
        self.name = self.model_id
        self.resolved = _revision(self.model_id, self.revision)
        st = _lib("sentence_transformers")
        start = time.perf_counter()
        self.model = st.SentenceTransformer(self.model_id, revision=self.revision, device="cpu")
        self.load_s = time.perf_counter() - start

    def encode(self, texts: list[str], kind: Kind) -> list[list[float]]:
        prefix = self.query_prefix if kind == "query" else self.doc_prefix
        vecs = self.model.encode([prefix + t for t in texts], normalize_embeddings=True)
        return [list(map(float, v)) for v in vecs]

    def info(self) -> dict[str, str]:
        dims = str(self.model.get_sentence_embedding_dimension())
        return {
            "model": self.model_id,
            "revision": self.resolved,
            "licence": self.licence,
            "dims": dims,
            "load_seconds": f"{self.load_s:.1f}",
        }


@dataclass
class TransformersChatGenerator:
    """Instruction-tuned causal LM through transformers, greedy decoding, CPU."""

    model_id: str
    licence: str
    revision: str | None = None
    max_new_tokens: int = 384
    template_kwargs: dict[str, Any] | None = None

    def __post_init__(self) -> None:
        self.name = self.model_id
        self.resolved = _revision(self.model_id, self.revision)
        tf = _lib("transformers")
        torch = _lib("torch")
        start = time.perf_counter()
        self.tok = tf.AutoTokenizer.from_pretrained(self.model_id, revision=self.revision)
        self.model = tf.AutoModelForCausalLM.from_pretrained(
            self.model_id, revision=self.revision, torch_dtype=torch.bfloat16
        )
        self.model.eval()
        self.torch = torch
        self.load_s = time.perf_counter() - start
        self.tokens_out = 0

    def generate(self, system: str, user: str) -> str:
        messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
        prompt = self.tok.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True, **(self.template_kwargs or {})
        )
        inputs = self.tok(prompt, return_tensors="pt")
        with self.torch.no_grad():
            out = self.model.generate(**inputs, max_new_tokens=self.max_new_tokens, do_sample=False)
        new = out[0][inputs["input_ids"].shape[1] :]
        self.tokens_out += int(new.shape[0])
        return str(self.tok.decode(new, skip_special_tokens=True))

    def info(self) -> dict[str, str]:
        return {
            "model": self.model_id,
            "revision": self.resolved,
            "licence": self.licence,
            "dtype": "bfloat16",
            "load_seconds": f"{self.load_s:.1f}",
        }


def build_embedder(spec: dict[str, Any]) -> Embedder:
    if spec["type"] == "lexical":
        return LexicalEmbedder()
    if spec["type"] == "sentence-transformers":
        return SentenceTransformerEmbedder(
            spec["id"],
            spec["licence"],
            spec.get("query_prefix", ""),
            spec.get("doc_prefix", ""),
            spec.get("revision"),
        )
    raise ValueError(f"unknown embedder type {spec['type']}")


def build_generator(spec: dict[str, Any]) -> Generator:
    if spec["type"] == "transformers-chat":
        return TransformersChatGenerator(
            spec["id"],
            spec["licence"],
            spec.get("revision"),
            spec.get("max_new_tokens", 384),
            spec.get("template_kwargs"),
        )
    raise ValueError(f"unknown generator type {spec['type']}")
