"""Staging checks for official ClamAV signatures (MS-3 blocker 3). Synthetic files only.

Run from the repository root on a machine with Docker and internet access:

    docker compose -f infra/clamav/staging/compose.yaml up -d --build
    python3 -I infra/clamav/staging/check_staging.py > clamav-staging-evidence.json

Without Docker (``--runtime native``), the same checks drive a local clamd and AI service that
the operator started; see ``infra/clamav/README.md``. The output then carries the label
"local official-signature verification": real official signatures, but not a staging host.

Each check prints one JSON object with what it saw: engine and signature versions, verdicts,
readiness codes. The output is labelled "staging verification" and is kept apart from the local
results with test signatures. Nothing here is uploaded anywhere; no file contains personal data.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import signal
import socket
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
COMPOSE = ["docker", "compose", "-f", str(ROOT / "infra/clamav/staging/compose.yaml")]
CLAMD = ("127.0.0.1", 3311)
AI_READY = "http://127.0.0.1:8100/health/ready"
FIXTURES = ROOT / "apps/ai-service/fixtures/ingestion"
# The EICAR test string, split so this file is not itself detected.
EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE!" + b"$H+H*"


def clamd(command: bytes, payload: bytes | None = None, timeout: float = 60) -> str:
    with socket.create_connection(CLAMD, timeout=timeout) as s:
        s.sendall(b"z" + command + b"\0")
        if payload is not None:
            for i in range(0, len(payload), 65536):
                chunk = payload[i : i + 65536]
                s.sendall(struct.pack(">I", len(chunk)) + chunk)
            s.sendall(struct.pack(">I", 0))
        out = b""
        while not out.endswith(b"\0"):
            part = s.recv(4096)
            if not part:
                break
            out += part
    return out.rstrip(b"\0").decode("utf-8", "replace")


def ready() -> tuple[int, dict[str, object]]:
    try:
        with urllib.request.urlopen(AI_READY, timeout=10) as r:  # noqa: S310 - fixed local URL
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")
    except OSError as e:
        return 0, {"error": type(e).__name__}


def docx_with(extra: bytes) -> bytes:
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("word/document.xml", "<w:document/>")
        z.writestr("word/media/x.bin", extra)
    return b.getvalue()


def pdf_with_attachment(payload: bytes) -> bytes:
    """A minimal PDF carrying ``payload`` as an embedded file (how a PDF carries an attachment)."""
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R"
        b" /Names << /EmbeddedFiles << /Names [(a.txt) 4 0 R] >> >> >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
        b"<< /Type /Filespec /F (a.txt) /EF << /F 5 0 R >> >>",
        b"<< /Type /EmbeddedFile /Length %d >>\nstream\n" % len(payload) + payload + b"\nendstream",
    ]
    out = b"%PDF-1.7\n"
    offsets = []
    for i, obj in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + obj + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    return out


def report(check: str, ok: bool, **facts: object) -> bool:
    print(json.dumps({"check": check, "ok": ok, **facts}, ensure_ascii=False), flush=True)
    return ok


def run(
    cmd: list[str],
    timeout: int = 600,
    env: dict[str, str] | None = None,
    cwd: Path | None = None,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # noqa: S603 - fixed arguments
        cmd, capture_output=True, text=True, timeout=timeout, check=False, env=env, cwd=cwd
    )


def compose(*args: str, timeout: int = 600) -> subprocess.CompletedProcess[str]:
    return run([*COMPOSE, *args], timeout=timeout)


STALE_PROBE = (
    "from makanna_ai.settings import settings\n"
    "from makanna_ai.ingestion import build_scanner\n"
    "try:\n print(build_scanner(settings).status())\n"
    "except Exception as e:\n print('REFUSED', e)"
)


class Docker:
    """The compose stack in compose.yaml."""

    label = "staging verification"

    def update(self) -> subprocess.CompletedProcess[str]:
        return compose("exec", "-T", "clamav", "freshclam", "--stdout", "--no-warnings")

    def update_offline(self) -> subprocess.CompletedProcess[str]:
        return compose("--profile", "checks", "run", "--rm", "freshclam-offline")

    def stop_engine(self) -> None:
        compose("stop", "clamav")

    def start_engine(self) -> None:
        compose("start", "clamav")

    def stale_probe(self) -> subprocess.CompletedProcess[str]:
        age = "MAKANNA_AI_CLAMD_MAX_SIGNATURE_AGE_HOURS=1"
        probe = ["uv", "run", "--no-dev", "python", "-c", STALE_PROBE]
        return compose("run", "--rm", "-e", age, "ai", *probe)


class Native:
    """A clamd and AI service the operator started on this machine (no Docker).

    Expects: clamd on 127.0.0.1:3311 started with ``$CLAMD_CONF`` (official signatures in its
    DatabaseDirectory), its pid in ``$CLAMD_PIDFILE``; freshclam configured by ``$FRESHCLAM_CONF``;
    the AI service on 127.0.0.1:8100 with ``MAKANNA_AI_ENVIRONMENT=staging``.
    """

    label = "local official-signature verification (not a staging host)"

    def __init__(self) -> None:
        self.clamd_conf = os.environ["CLAMD_CONF"]
        self.pidfile = Path(os.environ["CLAMD_PIDFILE"])
        self.freshclam_conf = os.environ["FRESHCLAM_CONF"]

    def update(self) -> subprocess.CompletedProcess[str]:
        conf = f"--config-file={self.freshclam_conf}"
        return run(["freshclam", conf, "--stdout", "--no-warnings"])

    def update_offline(self) -> subprocess.CompletedProcess[str]:
        # Same database, update source that cannot be reached (closed local port, no proxy).
        conf = (
            Path(self.freshclam_conf)
            .read_text()
            .replace("DatabaseMirror database.clamav.net", "PrivateMirror http://127.0.0.1:9")
        )
        offline = Path(self.freshclam_conf).with_suffix(".offline.conf")
        offline.write_text(conf + "\nMaxAttempts 1\nConnectTimeout 5\n")
        env = {k: v for k, v in os.environ.items() if "proxy" not in k.lower()}
        return run(["freshclam", f"--config-file={offline}", "--stdout", "--no-warnings"], env=env)

    def stop_engine(self) -> None:
        os.kill(int(self.pidfile.read_text().strip()), signal.SIGTERM)
        time.sleep(3)

    def start_engine(self) -> None:
        binary = shutil.which("clamd") or "clamd"
        subprocess.Popen(  # noqa: S603 - fixed arguments
            [binary, "-c", self.clamd_conf], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )

    def stale_probe(self) -> subprocess.CompletedProcess[str]:
        env = {
            **os.environ,
            "MAKANNA_AI_ENVIRONMENT": "staging",
            "MAKANNA_AI_CLAMD_HOST": CLAMD[0],
            "MAKANNA_AI_CLAMD_PORT": str(CLAMD[1]),
            "MAKANNA_AI_CLAMD_MAX_SIGNATURE_AGE_HOURS": "1",
        }
        cmd = ["uv", "run", "--offline", "--no-dev", "python", "-c", STALE_PROBE]
        return run(cmd, env=env, cwd=ROOT / "apps/ai-service")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--runtime", choices=("docker", "native"), default="docker")
    rt = Docker() if parser.parse_args().runtime == "docker" else Native()
    results: list[bool] = []
    print(json.dumps({"label": rt.label, "at": datetime.now(UTC).isoformat()}))

    version = clamd(b"VERSION")
    parts = version.split("/")
    results.append(
        report(
            "official-signatures-loaded",
            len(parts) == 3 and parts[1].isdigit(),
            version=version,
        )
    )
    status, body = ready()
    results.append(
        report("readiness-with-official-signatures", status == 200, status=status, body=body)
    )

    samples = {
        "eicar-plain": EICAR,
        "eicar-in-pdf": pdf_with_attachment(EICAR),
        "eicar-in-docx": docx_with(EICAR),
    }
    for name, data in samples.items():
        verdict = clamd(b"INSTREAM", data)
        results.append(report(f"blocked:{name}", verdict.endswith("FOUND"), verdict=verdict))
    # Information only: the official EICAR signature is anchored at the start of a file, as the
    # EICAR standard requires, so EICAR bytes appended after a PDF are not a detection test.
    appended = clamd(b"INSTREAM", (FIXTURES / "cv-en.pdf").read_bytes() + EICAR)
    print(json.dumps({"info": "eicar-appended-after-pdf", "verdict": appended}), flush=True)
    for name in ("cv-ar.pdf", "cv-en.pdf", "cv-mixed.pdf", "cv-scanned.pdf"):
        verdict = clamd(b"INSTREAM", (FIXTURES / name).read_bytes())
        results.append(report(f"clean:{name}", verdict.endswith("OK"), verdict=verdict))

    before = clamd(b"VERSION")
    update = rt.update()
    reload = clamd(b"RELOAD")
    time.sleep(10)
    after = clamd(b"VERSION")
    still = clamd(b"INSTREAM", EICAR)
    results.append(
        report(
            "update-and-reload",
            update.returncode in (0, 1) and reload == "RELOADING" and still.endswith("FOUND"),
            before=before,
            after=after,
            freshclam=update.returncode,
            note="returncode 1 means signatures were already current",
        )
    )

    offline = rt.update_offline()
    serving = clamd(b"INSTREAM", EICAR)
    results.append(
        report(
            "update-source-unreachable-keeps-current-signatures",
            offline.returncode != 0 and serving.endswith("FOUND"),
            freshclam=offline.returncode,
            verdict=serving,
        )
    )

    rt.stop_engine()
    down_status, down_body = ready()
    results.append(
        report("engine-down-fails-closed", down_status == 503, status=down_status, body=down_body)
    )
    rt.start_engine()
    for _ in range(60):
        time.sleep(10)
        up_status, up_body = ready()
        if up_status == 200:
            break
    results.append(report("engine-recovers", up_status == 200, status=up_status, body=up_body))

    # Stale signatures: an AI service whose maximum age is shorter than the signature age refuses.
    stale = rt.stale_probe()
    out = stale.stdout.strip().splitlines()[-1] if stale.stdout.strip() else stale.stderr[-200:]
    results.append(
        report(
            "stale-signatures-refused-when-older-than-limit",
            "SIGNATURES_STALE" in out or "REFUSED" in out,
            output=out,
            note="inconclusive if the daily signatures are under one hour old; rerun later",
        )
    )
    print(json.dumps({"summary": {"passed": sum(results), "checks": len(results)}}))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
