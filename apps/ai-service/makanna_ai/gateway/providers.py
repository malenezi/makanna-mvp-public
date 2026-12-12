"""Model providers behind the gateway (A07). Only the gateway calls them (doc 05 rule 5)."""

from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Protocol


class Provider(Protocol):
    """A model provider adapter. Real adapters (self-hosted or a contracted in-Kingdom provider) are
    added after Gate 1 (OD-05); each adapter declares its terms so the gateway can refuse it.
    """

    @property
    def name(self) -> str: ...
    @property
    def model(self) -> str: ...
    @property
    def model_version(self) -> str: ...
    @property
    def no_training(self) -> bool: ...  # AI-15: the provider must not train on submitted data
    @property
    def in_kingdom(self) -> bool: ...  # data residency: processing stays in the Kingdom
    @property
    def cost_per_1k_chars(self) -> float: ...  # SAR, used for metering and caps
    @property
    def dims(self) -> int: ...  # size of the vectors ``embed`` returns

    def embed(self, texts: list[str]) -> list[list[float]]: ...

    def generate(self, system: str, user: str) -> str: ...


class EmbeddingProvider(Protocol):
    """A provider that only embeds (A04): same terms as ``Provider``, plus its vector size."""

    @property
    def name(self) -> str: ...
    @property
    def model(self) -> str: ...
    @property
    def model_version(self) -> str: ...
    @property
    def no_training(self) -> bool: ...
    @property
    def in_kingdom(self) -> bool: ...
    @property
    def cost_per_1k_chars(self) -> float: ...
    @property
    def dims(self) -> int: ...

    def embed(self, texts: list[str]) -> list[list[float]]: ...


def _normalize_ar(text: str) -> str:
    text = re.sub("[ً-ْـ]", "", text)  # tashkeel and tatweel
    text = re.sub("[إأآ]", "ا", text)
    return text.replace("ى", "ي").replace("ة", "ه").lower()


@dataclass(frozen=True)
class DeterministicProvider:
    """Development and test stand-in: no model, no network, no cost.

    ``embed`` returns hashed character-trigram vectors with Arabic normalization (the benchmark's
    lexical baseline); ``generate`` returns a fixed JSON reply. It proves the gateway path, not
    model quality: real-model inference is not validated in this build.
    """

    name: str = "deterministic"
    model: str = "lexical-trigram-v1"
    model_version: str = "1"
    no_training: bool = True
    in_kingdom: bool = True
    cost_per_1k_chars: float = 0.0
    dims: int = 256
    reply: str = "{}"

    def embed(self, texts: list[str]) -> list[list[float]]:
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

    def generate(self, system: str, user: str) -> str:
        json.loads(self.reply)  # the stand-in only ever returns valid JSON
        return self.reply


# The only providers the service may build from configuration. Adding one is a code change that
# goes through review and Gate 1 (OD-05); configuration can only pick a name from this list and
# can never set a provider's terms (training, residency, price).
APPROVED_PROVIDERS: dict[str, type[DeterministicProvider]] = {
    "none": DeterministicProvider,
    "deterministic": DeterministicProvider,
}
