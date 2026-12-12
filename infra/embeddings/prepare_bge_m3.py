"""Fetch BAAI/bge-m3 (ONNX export) at its pinned revision and write the model directory (T-05-07).

Standard library only. Every file is checked against the SHA-256 recorded below before it is kept;
a mismatch stops the run and leaves nothing behind. The result is a directory the AI service loads
with ``MAKANNA_AI_EMBEDDING_PROVIDER=local-onnx`` and ``MAKANNA_AI_EMBEDDING_MODEL_DIR``.

    python3 -I infra/embeddings/prepare_bge_m3.py /path/to/models/bge-m3

The files are not committed (about 2.3 GB). Hosts needed: huggingface.co and its file CDN.
"""

from __future__ import annotations

import hashlib
import json
import sys
import tempfile
import urllib.request
from pathlib import Path

MODEL = "BAAI/bge-m3"
REVISION = "5617a9f61b028005a4858fdac845db406aefb181"
LICENCE = "MIT"
# Served name -> (path in the repository at REVISION, SHA-256).
FILES = {
    "model.onnx": (
        "onnx/model.onnx",
        "f84251230831afb359ab26d9fd37d5936d4d9bb5d1d5410e66442f630f24435b",
    ),
    "model.onnx_data": (
        "onnx/model.onnx_data",
        "1eebfb28493f67bba03ce0ef64bfdc7fc5a3bd9d7493f818bb1d78cd798416b4",
    ),
    "Constant_7_attr__value": (
        "onnx/Constant_7_attr__value",
        "cdf16f72c5d07b36484056e601ed9687f78477e5d85cee85a34f2406b7fb5906",
    ),
    "sentencepiece.bpe.model": (
        "sentencepiece.bpe.model",
        "cfc8146abe2a0488e9e2a0c56de7952f7c11ab059eca145a0a727afce0db2865",
    ),
}
MANIFEST = "makanna-ner-manifest.json"  # same manifest format and checks as the NER models


def fetch(path: str, dest: Path, expected: str) -> None:
    url = f"https://huggingface.co/{MODEL}/resolve/{REVISION}/{path}"
    digest = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=120) as res, dest.open("wb") as out:  # noqa: S310
        while chunk := res.read(1 << 20):
            digest.update(chunk)
            out.write(chunk)
    if digest.hexdigest() != expected:
        raise SystemExit(f"{path}: SHA-256 {digest.hexdigest()} does not match {expected}")


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    target = Path(sys.argv[1])
    if target.exists() and any(target.iterdir()):
        raise SystemExit(f"{target} is not empty")
    with tempfile.TemporaryDirectory(dir=target.parent if target.parent.exists() else None) as tmp:
        work = Path(tmp)
        for name, (path, sha) in FILES.items():
            print(f"fetching {path}", flush=True)
            fetch(path, work / name, sha)
        manifest = {
            "model": MODEL,
            "revision": REVISION,
            "licence": LICENCE,
            "conversion": "none: onnx/ files as published at the pinned revision",
            "files": {name: sha for name, (_, sha) in FILES.items()},
        }
        (work / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        target.mkdir(parents=True, exist_ok=True)
        for f in work.iterdir():
            f.rename(target / f.name)
    print(f"ready: {target}")


if __name__ == "__main__":
    main()
