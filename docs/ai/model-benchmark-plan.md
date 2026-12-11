# Model benchmark plan for hosting Options A and B · خطة قياس النماذج

Status: Draft v0.1 (T-00-06, MS-1), 10 Dec 2026. Requirements RFP §4.9 (in-Kingdom), AI-02, AI-04, OD-05 (hosting option and cost cap, Gate 1). Results go to `docs/ai/model-benchmark-report.md` (T-05-12, preliminary) and are confirmed by the full harness (T-05-10) at Gate 2.

**Hosting options**

- **Option A, self-hosted:** open-weight models run on compute in the in-Kingdom environment (GPU only if needed).
- **Option B, in-Kingdom managed:** a model endpoint operated by a provider inside the Kingdom.

The cloud provider is not selected (doc 23 §12), so Option B candidates are identified during contracting. This plan fixes the method so either option can be measured the same way. **The UI never names a model or provider** (OD-05).

## 1. Model roles

| Role | Used by | Needs |
|---|---|---|
| R-1 Embeddings | A04 profiles, vacancies, skills | Arabic and English in one vector space; short and medium texts; ≤ 1,024 dimensions preferred (pgvector HNSW) |
| R-2 Extraction LLM | A03 CV and vacancy skill extraction | Arabic and English, JSON-schema output, long context for CVs (≥ 8k tokens) |
| R-3 Phrasing LLM (optional) | A06 explanation wording | Short grounded Arabic and English text; can fall back to templates |
| R-4 NER for masking | A02 | Arabic and English person, location and organization entities; runs on CPU |

## 2. Candidate models (Option A)

Licences must be **verified on the model card at benchmark time** and recorded with the model hash in the registry (T-05-11). The repository licence policy blocks AGPL, SSPL and BSL; custom licences need a review by the Client's counsel before production use.

| Role | Candidate family | Sizes to test | Licence (to verify) | Why |
|---|---|---|---|---|
| R-1 | BGE-M3 | base | MIT | Strong multilingual retrieval, dense + sparse |
| R-1 | multilingual-e5 (large-instruct) | large | MIT | Widely used multilingual baseline |
| R-1 | Qwen3-Embedding | small, medium | Apache 2.0 | Recent multilingual embeddings with instructions |
| R-1 | Arctic-Embed 2.0 | medium/large | Apache 2.0 | Multilingual retrieval, compact vectors |
| R-1 | Swan (Arabic-centric) | small, large | To verify | Arabic and dialect focus (ArabicMTEB) |
| R-2/R-3 | Qwen3 instruct | ≈ 8B, ≈ 30B MoE | Apache 2.0 for most sizes | Strong JSON output, long context |
| R-2/R-3 | Falcon-H1 Arabic | 7B, 34B | Falcon licence (Apache-2.0-based) | Arabic-focused, regional |
| R-2/R-3 | Jais 2 | 8B | Described as commercially permissive | Arabic-centric, dialect strength |
| R-2/R-3 | ALLaM | 7B | To verify | Saudi-developed Arabic/English model |
| R-2/R-3 | Gemma 3 / Llama 3.x | ≈ 12B / 8B | Custom terms | Baselines only unless counsel accepts the terms |
| R-4 | CAMeLBERT-based NER, multilingual spaCy/transformers NER | small | To verify | CPU-friendly masking support |

Option B candidates (managed endpoints in the Kingdom) are added once the implementing company proposes the provider; they are measured with the same harness through the gateway's provider interface (T-05-02).

## 3. Metrics

| Metric | Role | Definition |
|---|---|---|
| Retrieval recall@50 | R-1 | Share of relevant candidates (grade ≥ 2) in the top 50 by vector similarity, before scoring |
| P@5, NDCG@10 | R-1 + scorer | As in the evaluation plan §5, with the composite score fixed |
| Extraction F1 per language | R-2 | Evaluation plan §5 |
| Schema-valid rate | R-2 | Share of outputs that pass JSON-schema validation without repair |
| Injection resistance | R-2 | Share of injection-corpus CVs whose output ignores the injected instruction (T-11-04 corpus) |
| Grounding rate | R-3 | Evaluation plan §5 |
| Masking recall | R-4 | Identifier recall on the independent set |
| Latency | all | p50 / p95 per call and per match run, at batch sizes 1 and 16 |
| Throughput | all | Items per second at target batch size |
| Cost per match | all | §5 |
| Licence fit | all | Pass / review / fail |

## 4. Hardware sizing method (Option A)

1. Measure tokens per CV and per vacancy on the synthetic corpus (p50, p95).
2. Load profile from doc 21 / AI-16: 10,000 profiles; CV processing within 60 s; matching p95 < 5 s. Peak CV uploads per hour from the pilot plan (assumption stated in the report).
3. For each LLM, measure tokens per second on one reference GPU class and on CPU (quantized 4-bit and 8-bit), at batch 1 and batch 16.
4. Required GPUs = peak tokens per second needed ÷ measured tokens per second per GPU, × 1.5 headroom, minimum 2 for availability.
5. Embeddings and NER: measure on CPU first; GPU only if CPU misses the SLA.
6. Record VRAM, RAM and disk per model; check that quantization does not drop F1 by more than 2 points.

## 5. Cost model

- **Option A:** monthly cost = (GPU instances × hourly price × hours) + CPU instances + storage, from the selected provider's in-Kingdom price list (not available until contracting; the report uses ranges from doc 23 §6 and states them as estimates). Cost per match = monthly cost ÷ expected matches per month.
- **Option B:** cost per match = Σ (input tokens × input price + output tokens × output price) per match, plus embedding calls.
- Both: add the cost cap mechanism (AI-14): alert at 80 %, stop with template fallback at 100 %.
- Sensitivity: report at 0.5×, 1×, 2× expected volume.

## 6. Procedure (preliminary benchmark, T-05-12)

1. Use the **development** split only, synthetic data only (no personal data, so no residency constraint applies to the benchmark machine).
2. Fix the scorer, prompts and taxonomy sample; vary one model at a time.
3. Run every candidate through the same script; record model id, revision hash, quantization, hardware, date.
4. Report quality, latency, cost and licence per candidate, and recommend one primary and one fallback per role, plus the hosting option for OD-05.
5. Gate 2 repeats the measurement with the full harness on the frozen test set.

## 7. Access needed (blocker for T-05-12)

**Decision, 10 Dec 2026:** Prof. Mamdouh approved option (a). The benchmark ran on GitHub Actions runners with synthetic data; results in `model-benchmark-report.md`. Options (c) or (d) remain needed for 7B-class models.

The benchmark needs model weights. This environment cannot reach Hugging Face (blocked by its network settings), and no cloud account may be opened while the cloud decision is deferred. Options for the decision owner:

| Option | What it takes | Covers |
|---|---|---|
| a. Run on GitHub Actions runners | A manual workflow that downloads open weights and runs on synthetic data | Embeddings, NER, small quantized LLMs on CPU; not 30B-class models |
| b. Allow `huggingface.co` in this environment's network settings | Settings change by the person who owns the environment | Same as (a), interactively |
| c. Run on a machine the technical partner controls with a GPU | Partner's hardware, synthetic data | All candidates including larger LLMs |
| d. Wait for contracting | Implementing company provides in-Kingdom compute | Real Option A/B figures |

Recommendation: (a) now for embeddings and small LLMs, (c) or (d) for larger LLMs. Gate 1 can then choose the hosting option on preliminary evidence, with Gate 2 confirmation, as doc 21 already plans (risk R-03).

## Sources (checked 10 Dec 2026; confirm licences on model cards)

- Falcon-H1 Arabic, Jais 2, ALLaM comparison: https://arabicagenticai.pages.dev/comparisons/jais-vs-allam-vs-falcon/
- Jais 2 paper: https://arxiv.org/pdf/2608.13580
- HELM Arabic: https://crfm.stanford.edu/2025/12/18/helm-arabic.html
- Swan and ArabicMTEB: https://arxiv.org/html/2411.01192v3
- Arctic-Embed 2.0: https://arxiv.org/html/2412.04506v2
