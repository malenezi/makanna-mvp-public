"""Cost metering and caps (AI-14): per request and per calendar month (Asia/Riyadh)."""

from __future__ import annotations

import fcntl
import hashlib
import json
import os
import threading
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

from makanna_ai.settings import APPROVED_MONTHLY_COST_CEILING

RIYADH = timezone(timedelta(hours=3), "Asia/Riyadh")


@dataclass(frozen=True)
class CostAlert:
    """Raised once per month when spending crosses the alert ratio. Carries amounts only."""

    month: str
    spent: float
    cap: float
    ratio: float


LEDGER_VERSION = 1


class LedgerError(Exception):
    """The ledger cannot be read or written, or its checksum does not match."""


class CostLedger:
    """Durable month totals (privacy gap 5): one JSON file, shared by every worker process.

    Each change happens under an exclusive ``flock`` on a sibling lock file: read, check, write a
    temporary file, ``fsync``, rename. The file carries a SHA-256 of its body, so a truncated or
    hand-edited ledger is detected. Any doubt raises :class:`LedgerError` and the meter refuses
    the call (fail closed): spending is never allowed on a total it cannot trust.
    The file holds amounts and month keys only, never text or identifiers.
    """

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock_path = path.with_name(path.name + ".lock")

    def _read(self) -> tuple[dict[str, float], set[str]]:
        if not self.path.exists():
            return {}, set()
        try:
            doc = json.loads(self.path.read_text(encoding="utf-8"))
            body = doc["body"]
            if doc.get("version") != LEDGER_VERSION or doc.get("sha256") != _digest(body):
                raise LedgerError("checksum")
            spent = {str(k): float(v) for k, v in body["spent"].items()}
            alerted = {str(m) for m in body["alerted"]}
        except LedgerError:
            raise
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
            raise LedgerError(type(e).__name__) from None
        if any(v < 0 for v in spent.values()):
            raise LedgerError("negative")
        return spent, alerted

    def _write(self, spent: dict[str, float], alerted: set[str]) -> None:
        body = {"spent": dict(sorted(spent.items())), "alerted": sorted(alerted)}
        doc = {"version": LEDGER_VERSION, "sha256": _digest(body), "body": body}
        tmp = self.path.with_name(f"{self.path.name}.{os.getpid()}.tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(doc, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.path)
        dir_fd = os.open(self.path.parent, os.O_RDONLY)
        try:
            os.fsync(dir_fd)
        finally:
            os.close(dir_fd)

    def update(
        self, change: Callable[[dict[str, float], set[str]], bool]
    ) -> tuple[dict[str, float], set[str]]:
        """Runs ``change`` on the current totals under the lock; writes when it returns True."""
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with open(self._lock_path, "a", encoding="utf-8") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                try:
                    spent, alerted = self._read()
                    if change(spent, alerted):
                        self._write(spent, alerted)
                    return spent, alerted
                finally:
                    fcntl.flock(lock, fcntl.LOCK_UN)
        except LedgerError:
            raise
        except OSError as e:
            raise LedgerError(type(e).__name__) from None

    def totals(self) -> dict[str, float]:
        return self.update(lambda _s, _a: False)[0]


def _digest(body: object) -> str:
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()


class CostMeter:
    """Per-request and monthly caps. With a :class:`CostLedger` the month's total survives
    restarts and is shared by every process (required whenever the monthly cap is above 0 or the
    environment is production); without one it lives in memory, which is only allowed in
    development while the cap is 0.
    """

    def __init__(
        self,
        monthly_cap: float,
        request_cap: float,
        alert_ratio: float = 0.8,
        on_alert: Callable[[CostAlert], None] | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        ledger: CostLedger | None = None,
    ) -> None:
        if monthly_cap < 0 or request_cap < 0 or not 0 < alert_ratio < 1:
            raise ValueError("caps must be >= 0 and the alert ratio between 0 and 1")
        # Defence in depth: the approved ceiling binds every meter, not only the one built from
        # settings, and a request cap can never exceed the monthly cap.
        if monthly_cap > APPROVED_MONTHLY_COST_CEILING:
            raise ValueError("monthly cap above the approved ceiling")
        if request_cap > monthly_cap:
            raise ValueError("request cap cannot exceed the monthly cap")
        self.monthly_cap = monthly_cap
        self.request_cap = request_cap
        self.alert_ratio = alert_ratio
        self.on_alert = on_alert
        self.clock = clock
        self.ledger = ledger
        self._spent: dict[str, float] = {}
        self._alerted: set[str] = set()
        self._lock = threading.Lock()

    def month(self) -> str:
        return self.clock().astimezone(RIYADH).strftime("%Y-%m")

    def spent(self) -> float:
        if self.ledger is not None:
            return self.ledger.totals().get(self.month(), 0.0)
        return self._spent.get(self.month(), 0.0)

    def reserve(self, cost: float) -> str | None:
        """Charges ``cost`` and returns None, or returns the refusal code and charges nothing.

        Check and charge happen under one lock (and, with a ledger, one file lock across
        processes), so concurrent calls cannot overshoot the cap. A ledger that cannot be read or
        written refuses with ``METER_UNAVAILABLE``.
        """
        if cost < 0:
            return "REQUEST_COST_CAP"
        if cost > self.request_cap:
            return "REQUEST_COST_CAP"
        month = self.month()
        outcome: dict[str, str | CostAlert] = {}

        def change(spent: dict[str, float], alerted: set[str]) -> bool:
            total = spent.get(month, 0.0) + cost
            if total > self.monthly_cap:
                outcome["refused"] = "MONTHLY_COST_CAP"
                return False
            spent[month] = total
            if (
                self.monthly_cap > 0
                and total >= self.alert_ratio * self.monthly_cap
                and month not in alerted
            ):
                alerted.add(month)
                outcome["alert"] = CostAlert(
                    month, total, self.monthly_cap, total / self.monthly_cap
                )
            return True

        with self._lock:
            if self.ledger is None:
                change(self._spent, self._alerted)
            else:
                try:
                    self.ledger.update(change)
                except LedgerError:
                    return "METER_UNAVAILABLE"
        refused = outcome.get("refused")
        if isinstance(refused, str):
            return refused
        alert = outcome.get("alert")
        if isinstance(alert, CostAlert) and self.on_alert:
            self.on_alert(alert)
        return None
