"""T-05-02: model gateway refuses unmasked payloads and unsafe providers, enforces cost caps,
tags versions and logs no text."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, datetime

import pytest

from makanna_ai.gateway import (
    CostAlert,
    CostMeter,
    DeterministicProvider,
    GatewayRefusal,
    ModelGateway,
    build_gateway,
)
from makanna_ai.gateway import meter as meter_module
from makanna_ai.masking import MASKING_VERSION, mask


@pytest.fixture
def test_ceiling(monkeypatch: pytest.MonkeyPatch) -> None:
    """Cap logic is tested with positive caps; the approved ceiling (0) is raised for that test
    only, in this process. Production code has no way to raise it."""
    monkeypatch.setattr(meter_module, "APPROVED_MONTHLY_COST_CEILING", 10.0)


@dataclass(frozen=True)
class PaidProvider(DeterministicProvider):
    name: str = "paid-stub"
    cost_per_1k_chars: float = 1.0  # 1 SAR per 1000 characters


def gateway(provider: DeterministicProvider | None = None, **caps: float) -> ModelGateway:
    meter = CostMeter(caps.get("monthly", 0.0), caps.get("request", 0.0))
    return ModelGateway(provider or DeterministicProvider(), meter)


@pytest.mark.parametrize(
    "text",
    [
        "Name: Sarah Example",
        "اتصل على 0500001234",
        "mail sara@makanna.test",
        "هوية 1034567812",
        "linkedin.com/in/sample",
        "تاريخ الميلاد: 14/03/1995",
    ],
)
def test_an_unmasked_payload_is_refused_before_the_provider_is_called(text: str) -> None:
    called: list[str] = []

    @dataclass(frozen=True)
    class Spy(DeterministicProvider):
        def embed(self, texts: list[str]) -> list[list[float]]:
            called.append("embed")
            return super().embed(texts)

    gw = gateway(Spy())
    with pytest.raises(GatewayRefusal) as refused:
        gw.embed("test", ["skills: SQL", text])
    assert refused.value.code == "UNMASKED_PAYLOAD"
    assert called == []
    assert gw.calls[-1].outcome == "refused:UNMASKED_PAYLOAD"


def test_a_masked_payload_passes_with_version_tags() -> None:
    gw = gateway()
    masked = mask("Name: Sarah Example. Skills: SQL, customer service. 0500001234").text
    result = gw.embed("profile_embedding", [masked], prompt_version="embed-v0")
    assert len(result.value) == 1 and len(result.value[0]) == 256
    assert result.call.tags() == {
        "provider": "deterministic",
        "model": "lexical-trigram-v1",
        "modelVersion": "1",
        "promptVersion": "embed-v0",
        "maskingVersion": MASKING_VERSION,
    }
    assert result.call.outcome == "ok"


def test_generate_goes_through_the_same_checks() -> None:
    gw = gateway()
    assert gw.generate("extraction", "Return JSON.", "Skills: SQL", "extract-v0").value == "{}"
    with pytest.raises(GatewayRefusal):
        gw.generate("extraction", "Return JSON.", "Contact: sara@makanna.test", "extract-v0")


def test_providers_that_may_train_or_process_abroad_are_refused() -> None:
    with pytest.raises(GatewayRefusal) as refused:
        gateway(DeterministicProvider(no_training=False)).embed("t", ["SQL"])
    assert refused.value.code == "PROVIDER_MAY_TRAIN"
    with pytest.raises(GatewayRefusal) as refused:
        gateway(DeterministicProvider(in_kingdom=False)).embed("t", ["SQL"])
    assert refused.value.code == "PROVIDER_OUTSIDE_KINGDOM"


def test_with_a_zero_cap_free_calls_pass_and_paid_calls_stop() -> None:
    assert gateway().embed("t", ["SQL"]).call.cost == 0
    with pytest.raises(GatewayRefusal) as refused:
        gateway(PaidProvider()).embed("t", ["SQL"])
    assert refused.value.code == "COST_CAP_REACHED"


def test_per_request_cap(test_ceiling: None) -> None:
    gw = gateway(PaidProvider(), monthly=10.0, request=0.5)
    gw.embed("t", ["x" * 400])  # 0.4 SAR
    with pytest.raises(GatewayRefusal) as refused:
        gw.embed("t", ["x" * 600])  # 0.6 SAR
    assert refused.value.detail == "REQUEST_COST_CAP"


def test_alert_once_at_80_percent_and_hard_stop_at_100_percent(test_ceiling: None) -> None:
    alerts: list[CostAlert] = []
    meter = CostMeter(10.0, 10.0, 0.8, on_alert=alerts.append)
    gw = ModelGateway(PaidProvider(), meter)
    gw.embed("t", ["x" * 7000])  # 7 SAR
    assert alerts == []
    gw.embed("t", ["x" * 1000])  # 8 SAR: alert
    gw.embed("t", ["x" * 1000])  # 9 SAR: no second alert
    assert [round(a.ratio, 2) for a in alerts] == [0.8]
    with pytest.raises(GatewayRefusal) as refused:
        gw.embed("t", ["x" * 2000])  # would reach 11 SAR
    assert refused.value.detail == "MONTHLY_COST_CAP"
    gw.embed("t", ["x" * 1000])  # exactly 10 SAR still fits
    assert meter.spent() == pytest.approx(10.0)


def test_the_monthly_total_resets_in_a_new_riyadh_month(test_ceiling: None) -> None:
    now = [datetime(2026, 12, 31, 20, 0, tzinfo=UTC)]  # 23:00 in Riyadh, still December
    meter = CostMeter(1.0, 1.0, clock=lambda: now[0])
    assert meter.reserve(1.0) is None
    assert meter.reserve(0.1) == "MONTHLY_COST_CAP"
    now[0] = datetime(2026, 12, 31, 21, 0, tzinfo=UTC)  # 00:00 on 1 January in Riyadh
    assert meter.reserve(0.1) is None


def test_logs_carry_no_text_or_identifiers(caplog: pytest.LogCaptureFixture) -> None:
    gw = gateway()
    caplog.set_level(logging.INFO, logger="makanna.gateway")
    gw.embed("t", ["Skills: SQL and accounting"])
    with pytest.raises(GatewayRefusal):
        gw.embed("t", ["phone 0500001234"])
    dumped = " ".join(f"{r.getMessage()} {r.__dict__}" for r in caplog.records)
    assert "accounting" not in dumped
    assert "0500001234" not in dumped
    assert "PHONE" in dumped  # the type is recorded, never the value


def test_the_deterministic_provider_is_deterministic() -> None:
    p = DeterministicProvider()
    assert p.embed(["محاسب"]) == p.embed(["محاسب"])
    assert p.embed(["محاسبة"])[0] != p.embed(["SQL"])[0]


def test_build_gateway_uses_the_stand_in_and_provisional_zero_cap() -> None:
    gw = build_gateway()
    assert gw.provider.name == "deterministic"
    assert gw.meter.monthly_cap == 0.0


def test_no_meter_can_exceed_the_approved_ceiling() -> None:
    with pytest.raises(ValueError, match="approved ceiling"):
        CostMeter(0.01, 0.0)
    with pytest.raises(ValueError, match="cannot exceed"):
        CostMeter(0.0, 0.01)


def test_a_refused_call_records_no_input_hash() -> None:
    gw = gateway()
    with pytest.raises(GatewayRefusal):
        gw.embed("test", ["اتصل على 0500001234"])
    assert gw.calls[-1].outcome == "refused:UNMASKED_PAYLOAD"
    assert gw.calls[-1].input_sha256 == ""
