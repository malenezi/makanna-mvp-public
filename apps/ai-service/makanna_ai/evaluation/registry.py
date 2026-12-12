"""Model registry and release gate (T-05-11, AI-11, TR-01).

``model-registry.json`` names every component that can change a suggestion, a rank or a reason
(masking, extraction, embeddings, matcher and its configuration, explanations, the evaluation
dataset) with the files that define it. ``check`` hashes those files now and compares them with
the latest recorded evaluation: any difference blocks the release until the harness is re-run on
the changed system and recorded with ``record``. A recorded evaluation must include reports
produced with the release models (an approved local embedding model and a NER recognizer), and its
report files must still match their hashes.

    python -m makanna_ai.evaluation.registry check
    python -m makanna_ai.evaluation.registry record --reports a.json b.json --note "..."
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parents[4]
REGISTRY = REPO / "apps" / "ai-service" / "model-registry.json"


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def component_hashes(registry: dict[str, Any], repo: Path = REPO) -> dict[str, str]:
    """One hash per component over its files (path and content, in order)."""
    out: dict[str, str] = {}
    for name, comp in sorted(registry["components"].items()):
        h = hashlib.sha256()
        for rel in comp["files"]:
            path = repo / rel
            if not path.is_file():
                raise FileNotFoundError(f"REGISTRY_FILE_MISSING: {rel}")
            h.update(rel.encode() + b"\0" + _sha(path).encode() + b"\n")
        out[name] = h.hexdigest()
    return out


def fingerprint(hashes: dict[str, str]) -> str:
    return hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()


def _release_report(report: dict[str, Any]) -> bool:
    from makanna_ai.embeddings.local import APPROVED_EMBEDDING_MODELS

    emb = report.get("embedding") or {}
    approved = {(m, r) for m, r in APPROVED_EMBEDDING_MODELS}
    masking = str(report.get("maskingBackend", ""))
    return (emb.get("model"), emb.get("modelVersion")) in approved and masking not in (
        "rules+none",
        "rules",
    )


def check(registry: dict[str, Any], repo: Path = REPO) -> list[str]:
    """Problems that block a release (empty when the latest evaluation covers the system)."""
    evaluations = registry.get("evaluations") or []
    if not evaluations:
        return ["no evaluation recorded"]
    latest = evaluations[-1]
    now = component_hashes(registry, repo)
    problems = [
        f"component changed since the last evaluation: {name}"
        for name in sorted(now)
        if latest["components"].get(name) != now[name]
    ]
    if latest.get("fingerprint") != fingerprint(latest["components"]):
        problems.append("evaluation record altered")
    release = False
    for r in latest.get("reports", []):
        path = repo / r["path"]
        if not path.is_file() or _sha(path) != r["sha256"]:
            problems.append(f"report missing or changed: {r['path']}")
            continue
        report = json.loads(path.read_text(encoding="utf-8"))
        release = release or _release_report(report)
        if report.get("grounding", {}).get("groundingRate") != 1.0:
            problems.append(f"report with ungrounded reasons: {r['path']}")
    if not release:
        problems.append("no report produced with the release models (approved embedder and NER)")
    return problems


def record(
    registry: dict[str, Any], reports: list[Path], note: str, repo: Path = REPO
) -> dict[str, Any]:
    hashes = component_hashes(registry, repo)
    entry = {
        "date": datetime.now(UTC).strftime("%Y-%m-%dT%H:%MZ"),
        "components": hashes,
        "fingerprint": fingerprint(hashes),
        "reports": [
            {"path": str(p.resolve().relative_to(repo)), "sha256": _sha(p)} for p in reports
        ],
        "note": note,
    }
    registry.setdefault("evaluations", []).append(entry)
    return entry


def main() -> None:  # pragma: no cover - CLI
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    rec = sub.add_parser("record")
    rec.add_argument("--reports", type=Path, nargs="+", required=True)
    rec.add_argument("--note", required=True)
    args = parser.parse_args()
    registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
    if args.cmd == "check":
        problems = check(registry)
        for p in problems:
            print(f"RELEASE_BLOCKED: {p}")
        if problems:
            sys.exit(1)
        print("release gate: the latest evaluation covers every registered component")
        return
    entry = record(registry, args.reports, args.note)
    REGISTRY.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(entry, indent=2))


if __name__ == "__main__":  # pragma: no cover
    main()
