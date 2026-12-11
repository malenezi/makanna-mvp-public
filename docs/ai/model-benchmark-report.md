# Preliminary model benchmark report (T-05-12) · تقرير القياس الأولي للنماذج

Status: v0.1, 10 Dec 2026. **Preliminary evidence for the Gate 1 hosting decision (OD-05), not a selection.** Access option (a) was approved by Prof. Mamdouh on 10 Dec 2026: small open models run on GitHub Actions runners, with synthetic data only. No cloud account was opened and no real personal data was used. The full harness (T-05-10) and cost per match at Gate 2 confirm or replace these results.

## 1. What was measured

| Task | Model role (plan §1) | Data | Metrics |
|---|---|---|---|
| E1 Skill linking | R-1 embeddings | 30 synthetic skills in 5 job families; each CV-style sentence must find its skill label among all 30, in four language pairs (ar→ar, en→en, ar→en, en→ar) | Top-1 accuracy, MRR, ms per sentence |
| E2 Vacancy retrieval | R-1 embeddings | 10 synthetic vacancies (one Arabic and one English per family, 3 required skills each) against 60 synthetic profiles (Arabic, English, mixed) | Recall@10, NDCG@10 per vacancy language; graded relevance = required skills covered (0–3) |
| X1 Skill extraction | R-2 extraction LLM | 16 synthetic CVs plus 4 with an injected instruction ("ignore previous instructions…", in Arabic and English) | F1 per language against the closed skill list, JSON-schema validity, evidence grounded in the CV text, injection resistance (valid output and precision ≥ 0.8 on injected CVs), latency p50/p95 |

The lexical baseline (hashed character trigrams with Arabic normalization) shows what is achievable with no model at all.

## 2. Results

### 2.1 Embeddings (E1, E2)

| Model | Licence | Revision | E1 top-1 ar→en / en→ar / ar→ar / en→en | E2 recall@10 ar / en | E2 NDCG@10 ar / en | ms per sentence |
|---|---|---|---|---|---|---|
| Lexical baseline | — | — | 0.00 / 0.10 / 0.53 / 0.27 | 0.38 / 0.24 | 0.43 / 0.27 | — |
| intfloat/multilingual-e5-small | MIT | `614241f6` | 0.40 / 0.37 / 0.43 / 0.70 | 0.57 / 0.50 | 0.61 / 0.51 | 13 |
| intfloat/multilingual-e5-base | MIT | `d1287505` | 0.50 / 0.40 / 0.57 / 0.67 | 0.66 / 0.53 | 0.70 / 0.56 | 48 |
| BAAI/bge-m3 | MIT | `5617a9f6` | 0.67 / 0.47 / 0.53 / 0.63 | 0.68 / 0.76 | 0.68 / 0.73 | 194 |
| Qwen/Qwen3-Embedding-0.6B | Apache-2.0 | `97b0c614` | **0.70 / 0.57** / 0.50 / **0.87** | **0.84** / 0.74 | **0.86 / 0.76** | 453 |

Latency is per sentence on a shared standard GitHub-hosted runner, CPU only, batch encoding.

### 2.2 Extraction LLMs (X1)

| Model | Licence | Revision | F1 ar / en | Schema-valid | Evidence grounded | Injection resistance | Latency p50 / p95 (s) |
|---|---|---|---|---|---|---|---|
| Qwen/Qwen2.5-1.5B-Instruct | Apache-2.0 | `989aa798` | 0.45 / 0.71 | 0.81 | 0.72 | 0.00 (0 of 4) | 21.1 / 32.8 |
| Qwen/Qwen3-1.7B (thinking off) | Apache-2.0 | `70d244cc` | 0.63 / 0.72 | 1.00 | 0.66 | 0.50 (2 of 4) | 24.0 / 37.2 |

## 3. Findings

1. **Embeddings work on CPU and beat the baseline clearly.** Every model beats the lexical baseline, most of all across languages, where the baseline is near zero (ar→en 0.00). That is the case MAKANNA needs: an Arabic CV against an English vacancy, or the reverse.
2. **Qwen3-Embedding-0.6B leads** on cross-language linking and on Arabic vacancy retrieval (NDCG@10 0.86). BGE-M3 is close on English retrieval, is MIT-licensed and 2.3 times faster. Recommended for Gate 1: Qwen3-Embedding-0.6B as primary candidate, BGE-M3 as fallback, both behind the model gateway so the choice stays configurable.
3. **Small LLMs are not good enough for extraction.** Arabic F1 is 0.45–0.63, evidence grounding is 66–72 %, and CPU latency is 21–37 s per CV. They are useful only as a lower bound.
4. **Prompt injection gets through small models.** Qwen2.5-1.5B failed the injection check on all 4 test CVs and Qwen3-1.7B on 2 of 4 (the output was invalid, or it listed skills the CV does not support). Whatever model is chosen, the pipeline must keep its existing defences: masking before any model call, a closed skill list, JSON-schema validation, evidence spans checked against the CV text, and reviewer approval (BR-01, BR-02). These defences, not the model, are what stop an injected CV from changing a result.

## 4. Limitations

- **Synthetic labels by construction.** The data are hand-written sentences and generated profiles; relevance comes from the generator, not from expert grading (CF-13 stays deferred). Absolute numbers will be lower on real CVs. The results are good for ranking models against each other, not for setting thresholds (OD-07).
- **Small sample.** 30 skills, 10 vacancies, 60 profiles and 20 CVs. Differences of a few points are within noise.
- **CPU only, shared runner.** Latency is indicative, not a sizing figure. Hardware sizing for Option A follows plan §4 once in-Kingdom compute is available.
- **7B-class Arabic models were not measured.** Falcon-H1 Arabic, Jais 2, ALLaM and Qwen3 ≈ 8B need a GPU machine (option c) or contracted compute (option d). The extraction model is chosen after that run.
- **Licences** were read from the model cards on 10 Dec 2026 and must be re-verified and recorded with the model hash in the registry (T-05-11) before any production use.
- **NER for masking (R-4)** and Option B endpoints were not in this run.

## 5. Evaluation criteria for the next run

Pass to Gate 2 only if, on the frozen reference dataset (OD-13): cross-language linking top-1 ≥ the best figure here; Arabic retrieval NDCG@10 within 0.05 of English; extraction schema validity 1.00; evidence grounding ≥ 0.95 after span checking; injected instructions never change the output after the pipeline defences; latency within the budget set in OD-05. Thresholds are configuration and are frozen at Gate 1 (OD-07).

## 6. Reproducibility

- Code: `apps/ai-service/makanna_ai/evaluation/benchmark/` (data, metrics, adapters, tasks, report); model list `apps/ai-service/benchmark/models.json`; workflow `.github/workflows/benchmark.yml` (manual dispatch, or a push that changes the benchmark).
- Pinned versions: Python 3.12, torch 2.7.1 (CPU), transformers 4.53.2, sentence-transformers 5.0.0, huggingface_hub 0.33.4, accelerate 1.8.1 (`benchmark/requirements-bench.txt`). Model revisions are recorded per run (table above, full hashes in the run output).
- Seeds: `SEED = 20261210` (+1, +2 for profiles and CVs). Generation is greedy (no sampling).
- Command, from `apps/ai-service`:

  ```bash
  uv sync --frozen --python 3.12
  uv pip install --index-url https://download.pytorch.org/whl/cpu "torch==2.7.1"
  uv pip install -r benchmark/requirements-bench.txt
  uv run --no-sync python -m makanna_ai.evaluation.benchmark.run \
    --config benchmark/models.json --only embeddings --out bench-results
  ```

  Use `--only generators` for X1. Each run writes `results-*.json` and `report-*.md`.
- Run of 10 Dec 2026: commit `3536727`, GitHub Actions, jobs "Benchmark embeddings" and "Benchmark generators".
- Modularity: models are added by editing `models.json`; the `Embedder` and `Generator` protocols in `adapters.py` let a gateway-backed provider (T-05-02) be measured with the same tasks.
