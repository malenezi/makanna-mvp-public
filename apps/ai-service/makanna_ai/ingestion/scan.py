"""Malware scan port (A01, T-05-04, real engine in MS-3 PR 49). Every file is scanned before any
parser touches it. A detection refuses the file; anything that does not end in a trustworthy
verdict refuses it too (fail closed).

Trust is assessed before every scan and recorded with the result:

* ``production``: ClamAV with official signatures no older than the configured age;
* ``test-signatures``: the real ClamAV engine with only locally built test signatures (EICAR and
  synthetic markers). It proves the engine path; it is not malware protection;
* ``development-only``: the EICAR-only stand-in in this module, which is not an antivirus at all.

Only ``production`` counts as a security scan. Ingestion refuses anything else unless the caller
explicitly allows it (local development and tests), and core refuses it in production.
"""

from __future__ import annotations

import re
import socket
import struct
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol

Verdict = Literal["clean", "infected"]
Trust = Literal["production", "test-signatures", "development-only"]


@dataclass(frozen=True)
class ScannerStatus:
    trust: Trust
    engine: str  # for example "ClamAV 1.5.5"; never file content
    signatures_version: str | None = None
    signatures_date: str | None = None  # ISO 8601, UTC


class Scanner(Protocol):
    @property
    def name(self) -> str: ...

    def status(self) -> ScannerStatus:
        """Engine and signature state; raises ``ScanUnavailableError`` when it cannot be known."""
        ...

    def scan(self, data: bytes) -> Verdict: ...


class ScanUnavailableError(Exception):
    """No trustworthy verdict (scanner down, timeout, error, stale signatures): refuse the file."""


# The EICAR anti-malware test file, assembled at run time so the repository never stores it.
EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE!" + b"$H+H*"


@dataclass(frozen=True)
class EicarOnlyScanner:
    """Development stand-in: detects only the EICAR test string. It proves the refusal path; it
    is not malware protection and always reports ``development-only``."""

    name: str = "eicar-only-dev"

    def status(self) -> ScannerStatus:
        return ScannerStatus(trust="development-only", engine="eicar-only-dev")

    def scan(self, data: bytes) -> Verdict:
        return "infected" if EICAR in data else "clean"


# "ClamAV 1.5.5/27500/Thu Dec 11 08:21:00 2026": engine, official database version and date. With
# only local test databases loaded clamd answers "ClamAV 1.5.5".
_VERSION = re.compile(r"^ClamAV (\d+\.\d+[\w.\-]*)(?:/(\d+)/(.+))?$")


@dataclass(frozen=True)
class ClamdScanner:
    """ClamAV daemon over TCP (``zVERSION``, ``zINSTREAM``). No network beyond the configured clamd.

    ``max_signature_age_hours`` bounds how old the official signatures may be (provisional
    configuration). A clamd without official signatures reports ``test-signatures``.
    """

    host: str
    port: int = 3310
    timeout: float = 30.0
    max_signature_age_hours: int = 48
    name: str = "clamd"
    chunk: int = 64 * 1024

    def _command(self, command: bytes, payload: bytes | None = None) -> str:
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout) as s:
                s.settimeout(self.timeout)
                s.sendall(command)
                if payload is not None:
                    for i in range(0, len(payload), self.chunk):
                        part = payload[i : i + self.chunk]
                        s.sendall(struct.pack("!I", len(part)) + part)
                    s.sendall(struct.pack("!I", 0))
                reply = b""
                while not reply.endswith(b"\0") and len(reply) < 4096:
                    got = s.recv(4096)
                    if not got:
                        break
                    reply += got
        except TimeoutError:
            raise ScanUnavailableError("TIMEOUT") from None
        except OSError as e:
            raise ScanUnavailableError(type(e).__name__) from None
        # Only a complete, well-formed reply is trusted; anything else refuses the file.
        if not reply.endswith(b"\0"):
            raise ScanUnavailableError("INCOMPLETE_REPLY")
        return reply[:-1].decode("ascii", "replace")

    def status(self, now: datetime | None = None) -> ScannerStatus:
        m = _VERSION.match(self._command(b"zVERSION\0"))
        if not m:
            raise ScanUnavailableError("UNTRUSTED_REPLY")
        engine = f"ClamAV {m.group(1)}"
        if not m.group(2):
            return ScannerStatus(trust="test-signatures", engine=engine)
        try:
            built = datetime.strptime(m.group(3).strip(), "%a %b %d %H:%M:%S %Y").replace(
                tzinfo=UTC
            )
        except ValueError:
            raise ScanUnavailableError("UNTRUSTED_REPLY") from None
        age_hours = ((now or datetime.now(UTC)) - built).total_seconds() / 3600
        if age_hours > self.max_signature_age_hours:
            # Out-of-date signatures are not a trustworthy scan: refuse until they are updated.
            raise ScanUnavailableError("SIGNATURES_STALE")
        return ScannerStatus(
            trust="production",
            engine=engine,
            signatures_version=m.group(2),
            signatures_date=built.isoformat(timespec="seconds"),
        )

    def scan(self, data: bytes) -> Verdict:
        text = self._command(b"zINSTREAM\0", data)
        if text == "stream: OK":
            return "clean"
        if text.startswith("stream: ") and text.endswith(" FOUND") and "ERROR" not in text:
            return "infected"
        # "... ERROR" (size limit, engine error) or anything unexpected: indeterminate.
        raise ScanUnavailableError("INDETERMINATE" if text.endswith("ERROR") else "UNTRUSTED_REPLY")

    def ping(self) -> bool:
        try:
            return self._command(b"zPING\0") == "PONG"
        except ScanUnavailableError:
            return False
