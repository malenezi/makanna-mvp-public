"""MS-3 PR 49: the ClamAV scanner. Fail closed whenever no trustworthy verdict exists.

Two parts:
* protocol tests against a scripted clamd (every outcome, including ones a real clamd rarely
  produces: stale signatures, garbled or partial replies, silence);
* real-engine tests against clamd with test signatures (``infra/clamav``), run when
  ``MAKANNA_TEST_CLAMD_PORT`` is set; synthetic files only, EICAR assembled at run time.
"""

from __future__ import annotations

import io
import os
import socket
import threading
import time
import zipfile
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from makanna_ai.ingestion import IngestionError, allow_dev_scanner, build_scanner, ingest
from makanna_ai.ingestion.scan import EICAR, ClamdScanner, ScanUnavailableError
from makanna_ai.settings import Settings

FIX = Path(__file__).resolve().parents[1] / "fixtures" / "ingestion"
PDF = "application/pdf"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
MARKER = b"MAKANNA-SYNTHETIC-MALWARE-TEST-MARKER-0001"


def clamd_date(t: datetime) -> str:
    return t.strftime("%a %b %d %H:%M:%S %Y")


FRESH = f"ClamAV 1.5.5/27500/{clamd_date(datetime.now(UTC) - timedelta(hours=3))}"
STALE = f"ClamAV 1.5.5/27400/{clamd_date(datetime.now(UTC) - timedelta(days=5))}"


class ScriptedClamd:
    """A TCP server speaking enough of clamd's protocol, with scripted answers per command."""

    def __init__(self, replies: dict[str, bytes | None]) -> None:
        self.replies = replies  # None: accept and never answer
        self.commands: list[str] = []
        self.sock = socket.socket()
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen(8)
        self.port = self.sock.getsockname()[1]
        self._stop = False
        threading.Thread(target=self._serve, daemon=True).start()

    def _serve(self) -> None:
        while not self._stop:
            try:
                conn, _ = self.sock.accept()
            except OSError:
                return
            threading.Thread(target=self._handle, args=(conn,), daemon=True).start()

    def _handle(self, conn: socket.socket) -> None:
        with conn:
            data = b""
            while b"\0" not in data:
                got = conn.recv(65536)
                if not got:
                    return
                data += got
            command = data.split(b"\0", 1)[0].decode()
            self.commands.append(command)
            if command == "zINSTREAM":
                while not data.endswith(b"\0\0\0\0"):
                    got = conn.recv(65536)
                    if not got:
                        return
                    data += got
            reply = self.replies.get(command, b"UNKNOWN COMMAND\0")
            if reply is None:
                time.sleep(3)
                return
            conn.sendall(reply)

    def close(self) -> None:
        self._stop = True
        self.sock.close()

    def scanner(self, **kw: Any) -> ClamdScanner:
        return ClamdScanner("127.0.0.1", self.port, timeout=kw.pop("timeout", 2), **kw)


@pytest.fixture
def clamd() -> Iterator[Callable[[dict[str, bytes | None]], ScriptedClamd]]:
    made: list[ScriptedClamd] = []

    def make(replies: dict[str, bytes | None]) -> ScriptedClamd:
        made.append(ScriptedClamd(replies))
        return made[-1]

    yield make
    for c in made:
        c.close()


def pdf(name: str) -> bytes:
    return (FIX / f"{name}.pdf").read_bytes()


# --- trust ----------------------------------------------------------------------------------------


def test_fresh_official_signatures_are_production(clamd: Any) -> None:
    c = clamd({"zVERSION": FRESH.encode() + b"\0", "zINSTREAM": b"stream: OK\0"})
    status = c.scanner().status()
    assert status.trust == "production" and status.engine == "ClamAV 1.5.5"
    assert status.signatures_version == "27500" and status.signatures_date
    p = ingest(pdf("cv-en"), PDF, c.scanner(), limits=None).provenance
    assert p["scanTrust"] == "production" and p["signaturesVersion"] == "27500"
    assert p["scannerEngine"] == "ClamAV 1.5.5"
    assert c.commands[-2:] == ["zVERSION", "zINSTREAM"]  # trust assessed before every scan


def test_stale_signatures_refuse_every_file(clamd: Any) -> None:
    c = clamd({"zVERSION": STALE.encode() + b"\0", "zINSTREAM": b"stream: OK\0"})
    with pytest.raises(ScanUnavailableError, match="SIGNATURES_STALE"):
        c.scanner().status()
    with pytest.raises(IngestionError, match="SCAN_UNAVAILABLE"):
        ingest(pdf("cv-en"), PDF, c.scanner(), limits=None, allow_dev_scanner=True)
    assert "zINSTREAM" not in c.commands  # the file never went to an untrusted scanner
    # The age limit is configuration (provisional): a longer limit accepts it.
    assert c.scanner(max_signature_age_hours=168).status().trust == "production"


def test_test_signatures_are_never_a_production_scan(clamd: Any) -> None:
    c = clamd({"zVERSION": b"ClamAV 1.5.5\0", "zINSTREAM": b"stream: OK\0"})
    assert c.scanner().status().trust == "test-signatures"
    with pytest.raises(IngestionError, match="SCANNER_NOT_APPROVED"):
        ingest(pdf("cv-en"), PDF, c.scanner(), limits=None)
    p = ingest(pdf("cv-en"), PDF, c.scanner(), limits=None, allow_dev_scanner=True).provenance
    assert p["scanTrust"] == "test-signatures" and "signaturesVersion" not in p


@pytest.mark.parametrize(
    "version",
    [b"garbage\0", b"ClamAV 1.5.5/27500/not a date\0", b"ClamAV 1.5.5/27500/", b""],
)
def test_an_unreadable_version_refuses(clamd: Any, version: bytes) -> None:
    c = clamd({"zVERSION": version})
    with pytest.raises(ScanUnavailableError):
        c.scanner().status()


# --- verdicts and failure modes -------------------------------------------------------------------


def test_clean_and_infected_verdicts(clamd: Any) -> None:
    c = clamd({"zVERSION": FRESH.encode() + b"\0", "zINSTREAM": b"stream: Win.Test.EICAR FOUND\0"})
    with pytest.raises(IngestionError, match="INFECTED") as e:
        ingest(pdf("cv-en"), PDF, c.scanner(), limits=None)
    assert e.value.provenance["scanVerdict"] == "infected"
    assert e.value.provenance["scanTrust"] == "production"


@pytest.mark.parametrize(
    ("reply", "code"),
    [
        (b"INSTREAM size limit exceeded. ERROR\0", "INDETERMINATE"),
        (b"stream: Can't allocate memory ERROR\0", "INDETERMINATE"),
        (b"stream: OK FOUND?\0", "UNTRUSTED_REPLY"),
        (b"stream: OK", "INCOMPLETE_REPLY"),
        (b"", "INCOMPLETE_REPLY"),
    ],
)
def test_indeterminate_and_partial_replies_refuse(clamd: Any, reply: bytes, code: str) -> None:
    c = clamd({"zVERSION": FRESH.encode() + b"\0", "zINSTREAM": reply})
    with pytest.raises(ScanUnavailableError, match=code):
        c.scanner().scan(b"%PDF-1.7 x")
    with pytest.raises(IngestionError, match="SCAN_UNAVAILABLE"):
        ingest(pdf("cv-en"), PDF, c.scanner(), limits=None)


def test_a_silent_scanner_times_out_and_refuses(clamd: Any) -> None:
    c = clamd({"zVERSION": FRESH.encode() + b"\0", "zINSTREAM": None})
    start = time.monotonic()
    with pytest.raises(ScanUnavailableError, match="TIMEOUT"):
        c.scanner(timeout=0.5).scan(b"%PDF-1.7 x")
    assert time.monotonic() - start < 2.5
    silent = clamd({"zVERSION": None})
    with pytest.raises(IngestionError, match="SCAN_UNAVAILABLE"):
        ingest(pdf("cv-en"), PDF, silent.scanner(timeout=0.5), limits=None)


def test_an_unreachable_scanner_refuses() -> None:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    scanner = ClamdScanner("127.0.0.1", port, timeout=1)
    assert scanner.ping() is False
    with pytest.raises(IngestionError, match="SCAN_UNAVAILABLE"):
        ingest(pdf("cv-en"), PDF, scanner, limits=None, allow_dev_scanner=True)


# --- configuration and readiness ------------------------------------------------------------------


def test_test_signatures_are_refused_outside_development() -> None:
    for env in ("staging", "production"):
        with pytest.raises(ValueError, match="Test signatures"):
            Settings(
                environment=env, allow_test_signatures=True, clamd_host="c", service_secret="s" * 32
            ).check()
    s = Settings(allow_test_signatures=True, clamd_host="127.0.0.1")
    assert allow_dev_scanner(s)
    assert not allow_dev_scanner(Settings(clamd_host="127.0.0.1"))
    with pytest.raises(ValueError, match="SIGNATURE_AGE"):
        Settings(clamd_max_signature_age_hours=0).check()
    built = build_scanner(Settings(clamd_host="h", clamd_timeout_s=7, clamd_port=1234))
    assert (built.host, built.port, built.timeout) == ("h", 1234, 7)  # type: ignore[attr-defined]


def test_readiness_reports_the_scanner(monkeypatch: pytest.MonkeyPatch, clamd: Any) -> None:
    from makanna_ai import main

    client = TestClient(main.app)
    monkeypatch.setattr(main.settings, "clamd_host", "127.0.0.1")
    c = clamd({"zVERSION": FRESH.encode() + b"\0"})
    monkeypatch.setattr(main.settings, "clamd_port", c.port)
    r = client.get("/health/ready")
    assert r.status_code == 200 and r.json()["checks"]["scanner"]["trust"] == "production"
    # T-05-07: the embedder in use is named; the stand-in is never presented as a model.
    assert r.json()["checks"]["embeddings"] == {
        "status": "ok",
        "provider": "deterministic",
        "model": "deterministic-stand-in (development-only)",
        "dimensions": 1024,
    }
    t = clamd({"zVERSION": b"ClamAV 1.5.5\0"})
    monkeypatch.setattr(main.settings, "clamd_port", t.port)
    assert client.get("/health/ready").status_code == 503  # test signatures, not allowed
    monkeypatch.setattr(main.settings, "allow_test_signatures", True)
    assert client.get("/health/ready").status_code == 200
    s = clamd({"zVERSION": STALE.encode() + b"\0"})
    monkeypatch.setattr(main.settings, "clamd_port", s.port)
    r = client.get("/health/ready")
    assert r.status_code == 503 and r.json()["checks"]["scanner"]["reason"] == "SIGNATURES_STALE"


# --- the real engine (clamd with test signatures) -------------------------------------------------

REAL_PORT = os.environ.get("MAKANNA_TEST_CLAMD_PORT")
real = pytest.mark.skipif(not REAL_PORT, reason="set MAKANNA_TEST_CLAMD_PORT (infra/clamav)")


def real_scanner(**kw: Any) -> ClamdScanner:
    return ClamdScanner("127.0.0.1", int(REAL_PORT or 0), **kw)


def docx_with(extra: bytes) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        body = "<w:p><w:r><w:t>سيرة ذاتية تجريبية للاختبار</w:t></w:r></w:p>"
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("word/document.xml", f"<w:document {w}><w:body>{body}</w:body></w:document>")
        z.writestr("word/media/note.bin", extra)
    return buf.getvalue()


@real
def test_real_engine_reports_test_signatures_and_clean_files() -> None:
    s = real_scanner()
    status = s.status()
    assert status.trust == "test-signatures" and status.engine.startswith("ClamAV ")
    for name in ("cv-ar", "cv-en", "cv-mixed", "cv-scanned"):
        assert s.scan(pdf(name)) == "clean"
    assert s.scan(docx_with(b"ordinary bytes")) == "clean"
    p = ingest(pdf("cv-ar"), PDF, s, allow_dev_scanner=True).provenance
    assert p["scanner"] == "clamd" and p["scanTrust"] == "test-signatures"


@real
@pytest.mark.parametrize(
    "data",
    [
        pytest.param(EICAR, id="eicar-file"),
        pytest.param((FIX / "cv-en.pdf").read_bytes() + EICAR, id="eicar-in-pdf"),
        pytest.param(docx_with(EICAR), id="eicar-in-docx"),
        pytest.param(docx_with(MARKER), id="synthetic-marker-in-docx"),
    ],
)
def test_real_engine_finds_test_malware_and_ingestion_refuses(data: bytes) -> None:
    s = real_scanner()
    assert s.scan(data) == "infected"
    with pytest.raises(IngestionError, match="INFECTED"):
        ingest(data, DOCX if data.startswith(b"PK") else PDF, s, allow_dev_scanner=True)


@real
def test_real_engine_size_limit_is_indeterminate() -> None:
    with pytest.raises(ScanUnavailableError, match="INDETERMINATE"):
        real_scanner().scan(b"%PDF-1.7 " + b"0" * (7 * 1024 * 1024))


@real
def test_real_engine_refused_in_production_mode() -> None:
    with pytest.raises(IngestionError, match="SCANNER_NOT_APPROVED"):
        ingest(pdf("cv-en"), PDF, real_scanner())
