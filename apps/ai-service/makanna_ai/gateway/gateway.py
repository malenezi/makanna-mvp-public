"""Model gateway A07 (T-05-02): the single path from this service to any model.

Before every call the gateway:
1. refuses a provider that does not guarantee no training on submitted data (AI-15) or in-Kingdom
   processing;
2. re-runs the masking verifier on every text and refuses the call on any identifier (TR-02,
   ADR-020), whatever the caller claims to have masked;
3. charges the estimated cost against the per-request and monthly caps; at the alert ratio it
   raises one alert per month, and at 100 % it stops with ``COST_CAP_REACHED`` so the caller can
   queue the job and tell the reviewer (graceful fallback, AI-14).

Every result carries version tags (provider, model, model version, prompt version, masking version)
and a call record without text: purpose, an input hash, sizes, cost, latency and outcome.
"""

from __future__ import annotations

import contextvars
import hashlib
import logging
import time
import uuid
from dataclasses import asdict, dataclass, field
from typing import NoReturn

from makanna_ai.gateway.meter import CostMeter
from makanna_ai.gateway.providers import EmbeddingProvider, Provider
from makanna_ai.masking import MASKING_VERSION, EntityType, MaskingError, verify

log = logging.getLogger("makanna.gateway")


class GatewayRefusal(Exception):  # noqa: N818 (a refusal, not an error)
    """A call the gateway would not make. ``code`` is stable; no payload text is attached."""

    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code = code
        self.detail = detail


@dataclass(frozen=True)
class ModelCall:
    """What may be stored or logged about a call: no text, no identifiers."""

    call_id: str
    purpose: str
    provider: str
    model: str
    model_version: str
    prompt_version: str
    masking_version: str
    input_sha256: str
    input_chars: int
    items: int
    cost: float
    latency_ms: int
    outcome: str

    def tags(self) -> dict[str, str]:
        return {
            "provider": self.provider,
            "model": self.model,
            "modelVersion": self.model_version,
            "promptVersion": self.prompt_version,
            "maskingVersion": self.masking_version,
        }


# Calls made while a job runs are collected here, so the job result (and core's audit entry) lists
# every model request and refusal of that job without any text.
job_calls: contextvars.ContextVar[list[ModelCall] | None] = contextvars.ContextVar(
    "job_calls", default=None
)


@dataclass(frozen=True)
class GatewayResult[T]:
    value: T
    call: ModelCall


@dataclass
class ModelGateway:
    provider: Provider
    meter: CostMeter
    calls: list[ModelCall] = field(default_factory=list)  # recent records (tests, monitoring)
    # A06/A04 split: embeddings may come from a separate, local model (T-05-07). The same checks
    # apply to it; without one, ``provider`` embeds.
    embedder: EmbeddingProvider | None = None

    @property
    def embedding_dims(self) -> int:
        return (self.embedder or self.provider).dims

    def embed(
        self,
        purpose: str,
        texts: list[str],
        prompt_version: str = "n/a",
        known: tuple[tuple[EntityType, str], ...] = (),
    ) -> GatewayResult[list[list[float]]]:
        source = self.embedder or self.provider
        call = self._admit(purpose, texts, prompt_version, known, source)
        started = time.perf_counter()
        vectors = source.embed(texts)
        return GatewayResult(vectors, self._done(call, started))

    def generate(
        self,
        purpose: str,
        system: str,
        user: str,
        prompt_version: str,
        known: tuple[tuple[EntityType, str], ...] = (),
    ) -> GatewayResult[str]:
        call = self._admit(purpose, [system, user], prompt_version, known)
        started = time.perf_counter()
        reply = self.provider.generate(system, user)
        return GatewayResult(reply, self._done(call, started))

    def _admit(
        self,
        purpose: str,
        texts: list[str],
        prompt_version: str,
        known: tuple[tuple[EntityType, str], ...],
        source: EmbeddingProvider | None = None,
    ) -> ModelCall:
        model = source or self.provider
        joined = "␞".join(texts)
        call = ModelCall(
            call_id=str(uuid.uuid4()),
            purpose=purpose,
            provider=model.name,
            model=model.model,
            model_version=model.model_version,
            prompt_version=prompt_version,
            masking_version=MASKING_VERSION,
            input_sha256=hashlib.sha256(joined.encode()).hexdigest(),
            input_chars=len(joined),
            items=len(texts),
            cost=round(len(joined) / 1000 * model.cost_per_1k_chars, 6),
            latency_ms=0,
            outcome="pending",
        )
        if not model.no_training:
            self._refuse(call, "PROVIDER_MAY_TRAIN")
        if not model.in_kingdom:
            self._refuse(call, "PROVIDER_OUTSIDE_KINGDOM")
        try:
            hits = sorted({t.value for text in texts for t in verify(text, known)})
        except MaskingError as e:
            self._refuse(call, "MASKING_FAILED", e.code)
        if hits:
            self._refuse(call, "UNMASKED_PAYLOAD", ",".join(hits))
        code = self.meter.reserve(call.cost)
        if code:
            # A meter it cannot trust stops the call like a reached cap, under its own code.
            self._refuse(
                call,
                "METER_UNAVAILABLE" if code == "METER_UNAVAILABLE" else "COST_CAP_REACHED",
                code,
            )
        return call

    def _refuse(self, call: ModelCall, code: str, detail: str = "") -> NoReturn:
        # A refused payload may hold identifiers, and a hash of a short identifier can be reversed
        # by guessing, so a refusal record keeps no input hash.
        refused = ModelCall(**{**asdict(call), "input_sha256": "", "outcome": f"refused:{code}"})
        self._record(refused, detail)
        raise GatewayRefusal(code, detail)

    def _done(self, call: ModelCall, started: float) -> ModelCall:
        latency = int((time.perf_counter() - started) * 1000)
        done = ModelCall(**{**asdict(call), "latency_ms": latency, "outcome": "ok"})
        self._record(done)
        return done

    def _record(self, call: ModelCall, detail: str = "") -> None:
        self.calls.append(call)
        collected = job_calls.get()
        if collected is not None:
            collected.append(call)
        del self.calls[:-1000]
        # Structured, text-free: types of identifiers found (never values), sizes and versions.
        log.info("model_call", extra={"model_call": asdict(call), "detail": detail})
