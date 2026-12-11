"""Benchmark runner: reads a JSON model list, runs every task for each model, writes results.

Usage: python -m makanna_ai.evaluation.benchmark.run --config benchmark/models.json \
           --out bench-results [--only embeddings|generators] [--annotate]
"""

from __future__ import annotations

import argparse
import gc
import json
import platform
import shutil
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .adapters import build_embedder, build_generator
from .report import render
from .tasks import extraction, skill_linking, vacancy_retrieval


def _environment() -> dict[str, str]:
    import os

    return {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "cpu_count": str(os.cpu_count()),
        "runner": os.environ.get("RUNNER_NAME", "local"),
        "date_utc": datetime.now(UTC).strftime("%Y-%m-%d %H:%M"),
    }


def _free_cache() -> None:
    gc.collect()
    cache = Path.home() / ".cache" / "huggingface" / "hub"
    if cache.exists():
        shutil.rmtree(cache, ignore_errors=True)


def run(config: dict[str, Any], only: str | None, annotate: bool) -> dict[str, Any]:
    results: dict[str, Any] = {"environment": _environment(), "embeddings": [], "generators": []}
    if only in (None, "embeddings"):
        for spec in config.get("embeddings", []):
            row: dict[str, Any] = {"spec": spec}
            try:
                start = time.perf_counter()
                emb = build_embedder(spec)
                row["info"] = emb.info()
                row["metrics"] = {**skill_linking(emb), **vacancy_retrieval(emb)}
                row["seconds"] = round(time.perf_counter() - start, 1)
            except Exception as exc:  # noqa: BLE001 - one model failing must not stop the run
                row["error"] = f"{type(exc).__name__}: {exc}"[:500]
            results["embeddings"].append(row)
            _emit(annotate, row)
            del row
            _free_cache()
    if only in (None, "generators"):
        for spec in config.get("generators", []):
            row = {"spec": spec}
            try:
                start = time.perf_counter()
                gen = build_generator(spec)
                row["info"] = gen.info()
                row["metrics"] = extraction(gen)
                row["seconds"] = round(time.perf_counter() - start, 1)
            except Exception as exc:  # noqa: BLE001
                row["error"] = f"{type(exc).__name__}: {exc}"[:500]
            results["generators"].append(row)
            _emit(annotate, row)
            _free_cache()
    return results


def _emit(annotate: bool, row: dict[str, Any]) -> None:
    """GitHub Actions notice per model, so results are readable from the check run itself."""
    if not annotate:
        return
    payload = json.dumps(
        {k: row.get(k) for k in ("info", "metrics", "error", "seconds")}, ensure_ascii=False
    )
    title = row["spec"].get("id") or row["spec"].get("type", "?")
    print(f"::notice title=bench {title}::{payload}", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("bench-results"))
    ap.add_argument("--only", choices=["embeddings", "generators"])
    ap.add_argument("--annotate", action="store_true")
    args = ap.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    results = run(config, args.only, args.annotate)
    args.out.mkdir(parents=True, exist_ok=True)
    name = args.only or "all"
    (args.out / f"results-{name}.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (args.out / f"report-{name}.md").write_text(render(results), encoding="utf-8")
    print(render(results))


if __name__ == "__main__":
    main()
