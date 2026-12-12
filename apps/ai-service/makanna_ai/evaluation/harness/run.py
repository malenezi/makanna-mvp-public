"""Harness CLI (T-05-10). Writes report.json and report.md; prints ``::notice`` lines on CI.

    python -m makanna_ai.evaluation.harness.run --split dev --skills extracted --out eval-out \
        [--data ../../data/synthetic/evaluation/eval-synth-v1] [--overrides overrides.json]

The embedder and NER backend come from the service settings (stand-in by default, a verified local
copy when configured). The test split is for release evaluation only (plan §4): pass ``--split
test`` deliberately; development work reads ``dev``.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Any

from makanna_ai.evaluation.harness.dataset import load
from makanna_ai.evaluation.harness.pipeline import run_system
from makanna_ai.evaluation.harness.report import evaluate, markdown

HERE = Path(__file__).resolve().parent
DEFAULT_DATA = HERE.parents[4] / "data" / "synthetic" / "evaluation" / "eval-synth-v1"
DEFAULT_CONFIG = HERE / "scoring-v0-provisional.json"


def run(
    split: str,
    skills_mode: str,
    data: Path = DEFAULT_DATA,
    config_path: Path = DEFAULT_CONFIG,
    overrides: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    from makanna_ai.gateway import build_gateway
    from makanna_ai.masking.ner import build_recognizer
    from makanna_ai.settings import settings

    vacancies, profiles, grades = load(data, split)
    config = json.loads(config_path.read_text(encoding="utf-8"))
    recognizer = build_recognizer(settings.ner_backend, settings.ner_model_dirs.split(","))
    backend = getattr(recognizer, "name", settings.ner_backend)
    result = run_system(vacancies, profiles, build_gateway(), config, skills_mode, recognizer)
    return evaluate(
        split, vacancies, profiles, grades, result, skills_mode, f"rules+{backend}", overrides
    )


def main() -> None:  # pragma: no cover - CLI
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", choices=("dev", "test"), default="dev")
    parser.add_argument("--skills", choices=("extracted", "confirmed"), default="extracted")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--overrides", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    overrides = json.loads(args.overrides.read_text(encoding="utf-8")) if args.overrides else None
    report = run(args.split, args.skills, args.data, args.config, overrides)
    args.out.mkdir(parents=True, exist_ok=True)
    name = f"report-{args.split}-{args.skills}"
    (args.out / f"{name}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (args.out / f"{name}.md").write_text(markdown(report), encoding="utf-8")
    m = report["matching"]["all"]
    line = (
        f"split={args.split} skills={args.skills} "
        f"P@5={m['precisionAt5']['mean']:.3f} NDCG@10={m['ndcgAt10']['mean']:.3f} "
        f"masking={report['masking']['maskingRate']:.3f} "
        f"exposureGap={report['fairness']['exposureGap']:.3f} "
        f"grounding={report['grounding']['groundingRate']:.2f}"
    )
    print(f"::notice title=AI harness::{line}" if os.environ.get("GITHUB_ACTIONS") else line)


if __name__ == "__main__":  # pragma: no cover
    main()
