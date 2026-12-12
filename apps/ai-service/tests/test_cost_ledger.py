"""Privacy gap 5: the cost meter's month total survives restarts and is shared by processes;
a ledger it cannot trust stops spending (fail closed)."""

from __future__ import annotations

import json
import multiprocessing
from pathlib import Path

import pytest

from makanna_ai.gateway import (
    CostAlert,
    CostLedger,
    CostMeter,
    DeterministicProvider,
    GatewayRefusal,
    ModelGateway,
)
from makanna_ai.gateway import meter as meter_module
from makanna_ai.settings import Settings


@pytest.fixture
def test_ceiling(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(meter_module, "APPROVED_MONTHLY_COST_CEILING", 10.0)


def meter(path: Path, **kw: object) -> CostMeter:
    return CostMeter(10.0, 10.0, ledger=CostLedger(path), **kw)  # type: ignore[arg-type]


def test_the_total_survives_a_restart(tmp_path: Path, test_ceiling: None) -> None:
    ledger = tmp_path / "ledger.json"
    assert meter(ledger).reserve(6.0) is None
    restarted = meter(ledger)
    assert restarted.spent() == pytest.approx(6.0)
    assert restarted.reserve(5.0) == "MONTHLY_COST_CAP"
    assert restarted.reserve(4.0) is None
    assert meter(ledger).spent() == pytest.approx(10.0)


def test_the_alert_is_raised_once_per_month_across_restarts(
    tmp_path: Path, test_ceiling: None
) -> None:
    ledger = tmp_path / "ledger.json"
    alerts: list[CostAlert] = []
    assert meter(ledger, on_alert=alerts.append).reserve(8.0) is None
    assert meter(ledger, on_alert=alerts.append).reserve(1.0) is None
    assert len(alerts) == 1


def test_the_ledger_holds_amounts_and_months_only(tmp_path: Path, test_ceiling: None) -> None:
    ledger = tmp_path / "ledger.json"
    meter(ledger).reserve(1.5)
    doc = json.loads(ledger.read_text())
    assert set(doc) == {"version", "sha256", "body"}
    assert set(doc["body"]) == {"spent", "alerted"}
    assert all(len(k) == 7 for k in doc["body"]["spent"])  # YYYY-MM


@pytest.mark.parametrize(
    "damage",
    [
        lambda text: text[: len(text) // 2],  # truncated
        lambda text: text.replace("1.5", "0.5"),  # edited without the checksum
        lambda _text: "not json",
        lambda _text: json.dumps({"version": 99, "sha256": "", "body": {}}),
    ],
)
def test_a_damaged_ledger_stops_spending(
    tmp_path: Path, test_ceiling: None, damage: object
) -> None:
    ledger = tmp_path / "ledger.json"
    meter(ledger).reserve(1.5)
    ledger.write_text(damage(ledger.read_text()))  # type: ignore[operator]
    gw = ModelGateway(DeterministicProvider(), meter(ledger))
    with pytest.raises(GatewayRefusal) as refused:
        gw.embed("t", ["SQL"])
    assert refused.value.code == "METER_UNAVAILABLE"


def test_an_unwritable_ledger_stops_spending(tmp_path: Path, test_ceiling: None) -> None:
    blocked = tmp_path / "file"
    blocked.write_text("")
    assert meter(blocked / "ledger.json").reserve(0.0) == "METER_UNAVAILABLE"


def _spend(path: str, n: int) -> None:
    setattr(meter_module, "APPROVED_MONTHLY_COST_CEILING", 10.0)  # noqa: B010 (this test process only)
    m = CostMeter(10.0, 1.0, ledger=CostLedger(Path(path)))
    for _ in range(n):
        m.reserve(0.1)


def test_processes_share_one_total_and_cannot_overshoot(tmp_path: Path, test_ceiling: None) -> None:
    ledger = tmp_path / "ledger.json"
    ctx = multiprocessing.get_context("fork")
    workers = [ctx.Process(target=_spend, args=(str(ledger), 40)) for _ in range(4)]
    for w in workers:
        w.start()
    for w in workers:
        w.join(30)
    # 160 attempts of 0.1 against a 10.0 cap: exactly 100 charged, none lost or doubled.
    assert meter(ledger).spent() == pytest.approx(10.0)


def test_settings_require_a_ledger_whenever_spending_is_possible() -> None:
    prod = {"environment": "production", "service_secret": "s" * 32, "clamd_host": "clamav"}
    with pytest.raises(ValueError, match="COST_LEDGER_PATH"):
        Settings(**prod).check()  # type: ignore[arg-type]
    Settings().check()  # development with the zero cap: in-memory meter allowed
