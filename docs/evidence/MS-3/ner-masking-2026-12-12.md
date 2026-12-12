# NER for masking with the pinned models (privacy gap 1, 12 Dec 2026)

**Evidence level: local runs on synthetic data in the build container, not CI.** Masking still does not guarantee anonymization; this closes the "no model" part of gap 1, not the need for an independent evaluation (CF-13).

The user approved fetching pinned, hash-checked model files from Hugging Face and running them locally on synthetic data at no cost (12 Dec 2026, 08:44 UTC). No provider or gateway call was made; the models run in-process on the CPU.

## Models

| | Arabic | English |
|---|---|---|
| Model | CAMeL-Lab/bert-base-arabic-camelbert-msa-ner | dslim/bert-base-NER |
| Revision | `54e2905e7c756883b00877cd48ed710a304af0d1` | `d1a3e8f13f8c3566299d95fcfc9a8d2382a9affc` |
| Licence | Apache-2.0 | MIT |
| Source file and SHA-256 (matches Hugging Face's published hash) | `pytorch_model.bin` `6bb57947…1bb51920` | `onnx/model.onnx` `963039b8…ae384617` |
| Conversion | pickle weights loaded with PyTorch's restricted unpickler (`weights_only=True`), exported to ONNX opset 17; max logit difference 1.9e-06 | none, the published ONNX file |
| Product file `model.onnx` SHA-256 | `ccce4083…d99c35a1` | `963039b8…ae384617` |
| Script routing | arabic | latin |

`infra/ner/prepare_models.py` downloads, verifies, converts and writes the manifests. A second run from scratch reproduced both directories byte for byte. The model files are not committed (≈ 430 MB each); deployment mounts them read-only.

## What changed in the AI service

- **`onnx` backend** (`makanna_ai/masking/ner.py`): ONNX Runtime on the CPU, no PyTorch or transformers in the product. Optional extra `ner` adds `onnxruntime` (MIT) and `numpy` (BSD-3-Clause), which pull in `flatbuffers` (Apache-2.0), `protobuf` (BSD-3-Clause) and `packaging` (Apache-2.0 or BSD-2-Clause). The `tokenizers` library was tried and dropped because it pulls in `tqdm` (MPL-2.0), outside the product licence list.
- **WordPiece tokenizer in plain Python** (`makanna_ai/masking/wordpiece.py`). Compared with the reference `tokenizers` library on 191 synthetic texts plus edge cases (diacritics, control and direction marks, emoji, CJK, presentation forms): identical token ids and offsets for both vocabularies (12,252 and 18,922 tokens, 0 mismatches).
- **Manifest `script`**: each model keeps only spans in its own script, and lines without that script are not sent to it. Without this, the Arabic model tagged "Python" as a place.
- **Line by line**: the models do not see line breaks, so a name alone on a header line merged with the next line's first word ("Qusai Alzahrani Software" as an organization). Each line is now its own input; lines are batched 16 per model call with padding.
- **Arabic family name after a model-found given name** joins the span by the same rule as a listed given name.
- **Persons only.** The models' place label is no longer mapped to an address placeholder (it was in the PR 50 interface, before any model ran). With it, NER masked «الرياض», «Jeddah» and «Dammam» in 11 of the 54 masking-set cases, which require city names kept: the city a seeker works in is needed for matching and is not an identifier on its own, and street addresses, postal and national address codes stay masked by the rules. Organizations and miscellaneous labels were already not masked.
- **Placeholders are never re-tagged**: the English model reads «[PERSON_1]» as a name, which broke idempotence and `verify`; model spans that touch a placeholder are ignored.
- Fail closed is unchanged: missing, altered or unverifiable files, or a missing library, make every masking call fail.

## Results (`ner-masking-eval-2026-12-12.json`)

Set `ner-masking-synthetic-v1`: 60 sentences per language with a synthetic name that has no cue, title or listed given name, and 20 per language with no person. Self-built, synthetic.

| | Rules only, ar | Rules + NER, ar | Rules only, en | Rules + NER, en |
|---|---|---|---|---|
| Names fully masked | 0.0 | **0.983** | 0.0 | **1.0** |
| Names partly masked | 0.0 | 0.0 | 0.033 | 0.0 |
| Skill terms kept | 1.0 | 1.0 | 1.0 | 1.0 |
| Person masks where nobody is named | 0.0 | 0.0 | 0.0 | 0.0 |
| No-person sentences with a place masked | 0 of 20 | 0 of 20 | 0 of 20 | 0 of 20 |

Remaining miss: «سديم المالكي» alone on a header line, with no context. A hyphen left between two placeholders («Kevin Al-Dossary») was fixed in this change: a hyphen or apostrophe between letters now counts as part of the word.

The 54-case masking set (`test-set-v2.json`) stays at 100 % with NER on: no leak, nothing required kept is masked, `verify` clean, masking idempotent.

Skill extraction is unchanged with NER on: the CV extraction set (named, benchmark CVs, benchmark profiles) and the 60-case vacancy set give identical results with and without NER.

Latency on 4 CPU cores, one thread per model: typical synthetic CV (≈ 240 characters) 0.16 s median, 0.26 s max; a 20,000-character document 6.7 s (36 s before batching). Model load 2.6 s at start-up. The masking input limit is 200,000 characters, which would take about a minute with NER; the load-limits work (privacy gaps and limits task) must set a lower text limit or budget for it.

## Tests

`tests/test_ner_onnx.py` (24 tests; the last two need the real models): tokenizer pieces and offsets, unknown and long words, control characters, grouping and whole-word widening, overlapping windows, script detection and routing, line handling, the Arabic family-name tail, the `onnx` backend failing closed, and the evaluation set. The last two run the real models (cue-less names, and the 54-case set at 100 %) when `MAKANNA_NER_MODEL_DIRS` points at them; both passed here. AI service suite, local: 321 passed, 7 skipped with the real models; 319 passed, 9 skipped without.

## Still open

- Independent evaluation on realistic data (CF-13): the set above is self-built.
- Names alone on a header line without context; disguised identifiers (gap 2).
- The models are general-domain NER; their behaviour on real CVs is not measured.
