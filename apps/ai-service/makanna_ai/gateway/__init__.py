"""Model gateway A07 (T-05-02)."""

from makanna_ai.gateway.gateway import GatewayRefusal, GatewayResult, ModelCall, ModelGateway
from makanna_ai.gateway.meter import CostAlert, CostLedger, CostMeter, LedgerError
from makanna_ai.gateway.providers import (
    APPROVED_PROVIDERS,
    DeterministicProvider,
    EmbeddingProvider,
    Provider,
)

__all__ = [
    "APPROVED_PROVIDERS",
    "CostAlert",
    "CostLedger",
    "CostMeter",
    "DeterministicProvider",
    "EmbeddingProvider",
    "GatewayRefusal",
    "GatewayResult",
    "LedgerError",
    "ModelCall",
    "ModelGateway",
    "Provider",
]


def build_gateway() -> ModelGateway:
    """The gateway as configured. Only the deterministic stand-in exists until a provider is
    chosen at Gate 1 (OD-05); other values of MAKANNA_AI_LLM_PROVIDER are refused."""
    import logging
    from pathlib import Path

    from makanna_ai.settings import settings

    provider_class = APPROVED_PROVIDERS.get(settings.llm_provider)
    if provider_class is None:
        raise ValueError(f"Model provider not approved: {settings.llm_provider}")
    settings.check()  # refuses caps above the approved ceiling
    alerts = logging.getLogger("makanna.gateway.cost")
    meter = CostMeter(
        settings.monthly_cost_cap,
        settings.request_cost_cap,
        settings.cost_alert_ratio,
        on_alert=lambda a: alerts.warning("cost_alert", extra={"cost_alert": a.__dict__}),
        ledger=CostLedger(Path(settings.cost_ledger_path)) if settings.cost_ledger_path else None,
    )
    return ModelGateway(provider_class(), meter, embedder=build_embedder())


def build_embedder() -> EmbeddingProvider:
    """The configured embedding provider. A local model that fails its checks raises: the service
    does not start with a broken embedder rather than embedding with something else."""
    from pathlib import Path

    from makanna_ai.embeddings.local import DIMENSIONS, LocalOnnxEmbedder
    from makanna_ai.settings import settings

    if settings.embedding_provider == "local-onnx":
        return LocalOnnxEmbedder(Path(settings.embedding_model_dir))
    return DeterministicProvider(dims=DIMENSIONS)


__all__ += ["build_embedder", "build_gateway"]
