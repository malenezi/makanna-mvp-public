"""Ingestion limits under load (T-05-04, MS-3 "limits under realistic load").

Submits a mix of synthetic CVs (Arabic, English, mixed PDFs and DOCX) and hostile files (zip bomb,
entity expansion, macros, corrupted, oversized) from many threads at once, as the AI service's job
threads would, through the production path: scan, then extraction in the limited worker process.
While it runs it samples the worker processes' memory and count from /proc. Synthetic data only;
the scanner is the development stand-in (the scan is not what is measured here).

Usage (from apps/ai-service): uv run python ../../infra/load/ingest-concurrency.py OUT.json
"""

from __future__ import annotations

import io
import json
import os
import statistics
import sys
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from makanna_ai.ingestion import EicarOnlyScanner, IngestionError, ingest
from makanna_ai.ingestion.isolated import Limits, active_workers

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / "apps" / "ai-service" / "fixtures" / "ingestion"
PDF = "application/pdf"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'


def docx(
    lines: list[str], extra: dict[str, bytes] | None = None, xml: bytes | None = None
) -> bytes:
    body = "".join(f"<w:p><w:r><w:t>{t}</w:t></w:r></w:p>" for t in lines)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        doc = f"<w:document {W}><w:body>{body}</w:body></w:document>"
        z.writestr("word/document.xml", xml or doc)
        for k, v in (extra or {}).items():
            z.writestr(k, v)
    return buf.getvalue()


def corpus() -> list[tuple[str, bytes, str, str]]:
    """(label, bytes, content type, expected outcome code or 'extracted')."""
    pdfs = {n: (FIX / f"{n}.pdf").read_bytes() for n in ("cv-ar", "cv-en", "cv-mixed")}
    long_cv = docx(
        [f"خبرة {i}: محاسبة وتدقيق وقوائم مالية Accounting experience {i}" for i in range(4000)]
    )
    good = [(f"pdf:{n}", b, PDF, "extracted") for n, b in pdfs.items()] + [
        ("docx:ar", docx(["المهارات: المحاسبة، التدقيق، Excel"] * 40), DOCX, "extracted"),
        ("docx:long", long_cv, DOCX, "extracted"),
    ]
    bomb = (
        b'<?xml version="1.0"?><!DOCTYPE d [<!ENTITY a "aaaaaaaaaa">'
        b'<!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]><d>&b;</d>'
    )
    hostile = [
        ("zip-bomb", docx(["x"], {"word/media/z.bin": b"\0" * 20_000_000}), DOCX, "ARCHIVE_LIMITS"),
        ("entity-bomb", docx([], xml=bomb), DOCX, "ACTIVE_CONTENT"),
        ("macros", docx(["x"], {"word/vbaProject.bin": b"\0" * 10}), DOCX, "MACROS"),
        ("corrupt-pdf", b"%PDF-1.7\n1 0 obj <<>> garbage %%EOF", PDF, "CORRUPTED"),
        ("oversize", b"%PDF-1.7\n" + b"0" * (5 * 1024 * 1024), PDF, "TOO_LARGE"),
    ]
    # 4 normal files for every hostile one, as a busy but realistic mix.
    out: list[tuple[str, bytes, str, str]] = []
    for i in range(200):
        out.append(hostile[(i // 5) % len(hostile)] if i % 5 == 4 else good[i % len(good)])
    return out


def worker_rss_mb() -> tuple[int, float]:
    """Running isolated workers (python -I -m makanna_ai.ingestion.worker) and their RSS total."""
    n, rss = 0, 0.0
    for pid in os.listdir("/proc"):
        if not pid.isdigit():
            continue
        try:
            cmd = Path(f"/proc/{pid}/cmdline").read_bytes()
            if b"makanna_ai.ingestion.worker" not in cmd:
                continue
            fields = dict(
                line.split(":", 1) for line in Path(f"/proc/{pid}/status").read_text().splitlines()
            )
            # A worker that has finished its output (state other than running or sleeping) is
            # exiting and already gave back its slot; count live ones only.
            if fields.get("State", "").strip()[:1] not in ("R", "S", "D"):
                continue
            if "VmRSS" in fields:
                rss += int(fields["VmRSS"].split()[0]) / 1024
                n += 1
        except OSError:
            continue
    return n, rss


def main(out_path: str) -> int:
    limits = Limits()  # the configured defaults: 30 s, 1024 MB, 20 s CPU, 4 parallel, 60 s wait
    scanner = EicarOnlyScanner()
    files = corpus()
    samples: list[tuple[int, float]] = []
    stop = threading.Event()

    def sample() -> None:
        while not stop.is_set():
            samples.append(worker_rss_mb())
            time.sleep(0.02)

    def one(item: tuple[str, bytes, str, str]) -> dict[str, object]:
        label, data, ctype, expected = item
        t0 = time.perf_counter()
        try:
            r = ingest(data, ctype, scanner, limits=limits, allow_dev_scanner=True)
            got: str = r.status
        except IngestionError as e:
            got = e.code
        return {
            "label": label,
            "expected": expected,
            "got": got,
            "seconds": round(time.perf_counter() - t0, 3),
        }

    sampler = threading.Thread(target=sample, daemon=True)
    sampler.start()
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=32) as ex:  # more job threads than worker slots
        results = list(ex.map(one, files))
    wall = time.perf_counter() - t0
    stop.set()
    sampler.join()

    secs = sorted(float(r["seconds"]) for r in results)  # type: ignore[arg-type]
    mismatches = [r for r in results if r["got"] != r["expected"]]
    peak_n = max((n for n, _ in samples), default=0)
    peak_rss = max((m for _, m in samples), default=0.0)
    got_codes = {str(r["got"]) for r in results}
    report = {
        "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "host": {"cpus": os.cpu_count()},
        "limits": limits.__dict__,
        "files": len(files),
        "jobThreads": 32,
        "wallSeconds": round(wall, 2),
        "throughputPerMinute": round(len(files) / wall * 60, 1),
        "secondsPerFile": {
            "p50": statistics.median(secs),
            "p95": secs[int(0.95 * len(secs)) - 1],
            "max": secs[-1],
        },
        "workers": {
            "peakObservedProcesses": peak_n,
            "peakGauge": active_workers()[1],
            "peakRssMbTotal": round(peak_rss, 1),
            "boundMb": limits.max_parallel * limits.memory_mb,
        },
        "outcomes": {k: sum(1 for r in results if r["got"] == k) for k in sorted(got_codes)},
        "mismatches": mismatches,
        "scanner": "eicar-only-dev (development stand-in; scan not measured)",
        "evidenceLevel": "local run, not CI, not staging",
    }
    # Limits tripped under load: the same burst with limits too tight for any file. Every file
    # must stop with a limit code and no worker process may be left behind.
    trips: dict[str, dict[str, int]] = {}
    for name, tight in (
        ("memory", Limits(memory_mb=16, max_parallel=4)),
        ("time", Limits(timeout_s=0.05, max_parallel=4)),
    ):
        good = [f for f in files if f[3] == "extracted"][:60]

        def tripped(item: tuple[str, bytes, str, str], tight: Limits = tight) -> str:
            try:
                r = ingest(item[1], item[2], scanner, limits=tight, allow_dev_scanner=True)
                return r.status
            except IngestionError as e:
                return e.code

        with ThreadPoolExecutor(max_workers=32) as ex:
            codes = list(ex.map(tripped, good))
        time.sleep(0.5)
        trips[name] = {c: codes.count(c) for c in sorted(set(codes))}
        trips[name]["leftoverWorkers"] = worker_rss_mb()[0]
    report["limitTrips"] = trips
    Path(out_path).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    keys = ("wallSeconds", "secondsPerFile", "workers", "outcomes", "limitTrips")
    print(json.dumps({k: report[k] for k in keys}))
    ok = (
        not mismatches
        and report["workers"]["peakGauge"] <= limits.max_parallel  # type: ignore[index]
        and trips["memory"].get("extracted", 0) == 0
        and trips["time"].get("extracted", 0) == 0
        and all(t["leftoverWorkers"] == 0 for t in trips.values())
    )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
