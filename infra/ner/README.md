# NER models for masking (privacy gap 1)

The AI service can add a named-entity layer to masking: two token-classification models, one per script, run with ONNX Runtime on the CPU from local, read-only directories. Nothing is downloaded at run time and no model is called over the network.

| Directory | Model | Revision | Licence | Script |
|---|---|---|---|---|
| `camel-msa-ner` | CAMeL-Lab/bert-base-arabic-camelbert-msa-ner | `54e2905e7c756883b00877cd48ed710a304af0d1` | Apache-2.0 | arabic |
| `dslim-bert-base-ner` | dslim/bert-base-NER | `d1a3e8f13f8c3566299d95fcfc9a8d2382a9affc` | MIT | latin |

## Prepare

`prepare_models.py` downloads the pinned files from huggingface.co, checks the large files against the SHA-256 published for that revision, converts the Arabic model's pickle weights to ONNX in a separate tool environment (the product never loads pickle), and writes `makanna-ner-manifest.json` with the SHA-256 of every file the service loads. Two runs produce identical files.

```sh
uv venv /tmp/ner-tool && VIRTUAL_ENV=/tmp/ner-tool uv pip install torch transformers onnx onnxruntime
/tmp/ner-tool/bin/python -I infra/ner/prepare_models.py /srv/makanna/ner
```

## Use

```sh
cd apps/ai-service && uv sync --extra ner
MAKANNA_AI_NER_BACKEND=onnx \
MAKANNA_AI_NER_MODEL_DIRS=/srv/makanna/ner/camel-msa-ner,/srv/makanna/ner/dslim-bert-base-ner \
uv run uvicorn makanna_ai.main:app
```

A missing, altered or unverifiable file, or a missing library, makes every masking call fail closed and readiness report the recognizer as unavailable. Only person names are masked by the models; places, organizations and other labels are left to the rules.

Evidence: `docs/evidence/MS-3/ner-masking-2026-12-12.md`.
