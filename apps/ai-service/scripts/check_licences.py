"""Licence check and inventory for the AI service's product dependencies (no dev tools).

Lists every package `uv export --no-dev --all-extras` would install, reads its licence from the
installed metadata (License-Expression, then License, then classifiers) and checks it against
docs/governance/licence-exceptions.json: allowed licences pass; anything else must be listed there
with status "approved". Writes the inventory as JSON when given a path. Exit 1 on any other case.

Usage (from apps/ai-service): uv run python scripts/check_licences.py [inventory.json]
"""

from __future__ import annotations

import importlib.metadata as md
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
POLICY = json.loads((ROOT / "docs/governance/licence-exceptions.json").read_text())
ALIASES = {
    "MIT License": "MIT",
    "Apache 2.0": "Apache-2.0",
    "Apache Software License": "Apache-2.0",
    "BSD License": "BSD-3-Clause",
}


def product_packages() -> list[str]:
    uv = shutil.which("uv") or "uv"
    out = subprocess.run(  # noqa: S603 - fixed argv
        [
            uv,
            "export",
            "--no-dev",
            "--all-extras",
            "--format",
            "requirements-txt",
            "--no-hashes",
            "--no-emit-project",
            "--frozen",
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    names = {re.split(r"[=;<>\s\[]", line, maxsplit=1)[0] for line in out.splitlines()}
    return sorted(n for n in names if n and not n.startswith(("#", "-")))


def licence_of(name: str) -> tuple[str, str]:
    meta = md.metadata(name)
    expr = meta.get("License-Expression") or (meta.get("License") or "").split("\n")[0].strip()
    if not expr:
        classifiers = [c.split("::")[-1].strip() for c in meta.get_all("Classifier") or []]
        expr = " OR ".join(c for c in classifiers if "License" in c)
    return meta["Version"], ALIASES.get(expr, expr)


def main(argv: list[str]) -> int:
    allowed = set(POLICY["allowed"])
    exceptions = {e["package"]: e for e in POLICY["exceptions"] if e["ecosystem"] == "python"}
    inventory, problems = [], []
    for name in product_packages():
        version, licence = licence_of(name)
        parts = {p.strip("() ") for p in re.split(r"\s+(?:OR|AND)\s+", licence)}
        ok = bool(parts) and parts <= allowed
        ex = exceptions.get(name)
        status = "allowed" if ok else (ex["status"] if ex else "unlisted")
        inventory.append(
            {"package": name, "version": version, "licence": licence, "status": status}
        )
        if status not in ("allowed", "approved"):
            problems.append(f"{name} {version}: {licence} ({status})")
    if len(argv) > 1:
        Path(argv[1]).write_text(json.dumps(inventory, indent=2) + "\n")
    print(f"{len(inventory)} product packages checked")
    for p in problems:
        print("LICENCE_NOT_APPROVED:", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
