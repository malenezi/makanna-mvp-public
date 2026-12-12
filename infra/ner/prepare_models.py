"""Prepares the two NER model directories used for masking (privacy gap 1). Run once per machine.

Downloads the pinned revisions from huggingface.co, checks every large file against the SHA-256
published for that revision, converts the Arabic model's pickle weights to ONNX (the product never
loads pickle files), and writes ``makanna-ner-manifest.json`` in each directory. The AI service
then loads the directories read-only with ``MAKANNA_AI_NER_BACKEND=onnx``.

Run it in a separate tool environment, not the product's (the conversion needs PyTorch):

    uv venv /tmp/ner-tool
    VIRTUAL_ENV=/tmp/ner-tool uv pip install torch transformers onnx onnxruntime
    /tmp/ner-tool/bin/python -I infra/ner/prepare_models.py /srv/makanna/ner

Synthetic data only is ever run through these models outside production. No model is called over
the network at run time.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sys
import urllib.request
from pathlib import Path

HF = "https://huggingface.co"
MODELS = {
    "camel-msa-ner": {
        "model": "CAMeL-Lab/bert-base-arabic-camelbert-msa-ner",
        "revision": "54e2905e7c756883b00877cd48ed710a304af0d1",
        "licence": "Apache-2.0",
        "script": "arabic",
        "files": {
            "pytorch_model.bin": "6bb57947c055feedfb765d3b82f2ae5efbf7c01be6bc289b9e51968d1bb51920",
            "config.json": None,
            "vocab.txt": None,
            "README.md": None,
        },
    },
    "dslim-bert-base-ner": {
        "model": "dslim/bert-base-NER",
        "revision": "d1a3e8f13f8c3566299d95fcfc9a8d2382a9affc",
        "licence": "MIT",
        "script": "latin",
        "files": {
            "onnx/model.onnx": "963039b81eec5b33e23d84826ccdf1e8f8ada776f320e692113034cfae384617",
            "onnx/config.json": None,
            "onnx/vocab.txt": None,
            "README.md": None,
        },
    },
}
# Small text files are fixed by the pinned revision (a git commit); their hashes are recorded in
# the manifest after download.


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(model: str, revision: str, name: str, dest: Path) -> None:
    url = f"{HF}/{model}/resolve/{revision}/{name}"
    with urllib.request.urlopen(url, timeout=600) as r, dest.open("wb") as f:  # noqa: S310
        shutil.copyfileobj(r, f)


def convert_camel(src: Path, dst: Path) -> str:
    import torch  # type: ignore[import-not-found]
    from transformers import BertConfig, BertForTokenClassification  # type: ignore[import-not-found]

    # weights_only=True: torch's restricted unpickler, which refuses arbitrary objects.
    state = torch.load(src / "pytorch_model.bin", map_location="cpu", weights_only=True)
    model = BertForTokenClassification(BertConfig.from_pretrained(src))
    model.load_state_dict(state, strict=False)
    model.eval()
    ids = torch.tensor([[2, 5, 6, 3]])
    names = ["input_ids", "attention_mask", "token_type_ids", "logits"]
    torch.onnx.export(
        model,
        (ids, torch.ones_like(ids), torch.zeros_like(ids)),
        str(dst / "model.onnx"),
        input_names=names[:3],
        output_names=names[3:],
        dynamic_axes={n: {0: "batch", 1: "seq"} for n in names},
        opset_version=17,
        dynamo=False,
    )
    with torch.no_grad():
        ref = model(ids, torch.ones_like(ids), torch.zeros_like(ids)).logits.numpy()
    import onnxruntime as ort  # type: ignore[import-not-found]

    out = ort.InferenceSession(str(dst / "model.onnx")).run(
        None,
        {
            "input_ids": ids.numpy(),
            "attention_mask": torch.ones_like(ids).numpy(),
            "token_type_ids": torch.zeros_like(ids).numpy(),
        },
    )[0]
    diff = float(abs(out - ref).max())
    if diff > 1e-3:
        raise SystemExit(f"ONNX output differs from PyTorch by {diff}")
    steps = "torch.load(weights_only=True) -> torch.onnx.export opset 17"
    return f"{steps}; max abs logit diff {diff:.1e}"


def main() -> None:
    root = Path(sys.argv[1])
    for dirname, spec in MODELS.items():
        raw = root / f"{dirname}.download"
        out = root / dirname
        raw.mkdir(parents=True, exist_ok=True)
        out.mkdir(parents=True, exist_ok=True)
        source: dict[str, str] = {}
        for name, expected in spec["files"].items():  # type: ignore[attr-defined]
            local = raw / Path(name).name
            fetch(str(spec["model"]), str(spec["revision"]), name, local)
            digest = sha256(local)
            if expected and digest != expected:
                raise SystemExit(f"{name}: SHA-256 {digest} is not the published {expected}")
            source[name] = digest
        if dirname == "camel-msa-ner":
            conversion = convert_camel(raw, out)
        else:
            shutil.copy(raw / "model.onnx", out / "model.onnx")
            conversion = "none: onnx/model.onnx as published at the pinned revision"
        for name in ("config.json", "vocab.txt"):
            shutil.copy(raw / name, out / name)
        shutil.copy(raw / "README.md", out / "MODEL_CARD.md")
        files = {n: sha256(out / n) for n in ("model.onnx", "vocab.txt", "config.json")}
        manifest = {
            "model": spec["model"],
            "revision": spec["revision"],
            "licence": spec["licence"],
            "script": spec["script"],
            "source": source,
            "conversion": conversion,
            "files": files,
        }
        (out / "makanna-ner-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        shutil.rmtree(raw)
        print(json.dumps({"dir": str(out), "files": files}))


if __name__ == "__main__":
    main()
