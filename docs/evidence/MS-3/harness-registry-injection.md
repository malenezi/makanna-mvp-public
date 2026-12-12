# T-05-10 harness, T-05-11 registry and release gate, T-11-04 injection corpus: evidence

Status: **In Review** (12 Dec 2026). Local evidence only: GitHub Actions is refused for billing, so
none of this is CI-verified. Synthetic data only; models run locally from verified files (D-19); no
provider call; cost 0.

## T-05-10 Evaluation harness (A08)

Requirements AI-09, AI-10, AI-17, AI-18, X7. Criteria (doc 13): "Runs on dev set in CI; breakdown by
language & job family; reviewer overrides exported as evaluation signal".

| Part | Where | What it does |
|---|---|---|
| Reference dataset | `makanna_ai/evaluation/harness/dataset.py`, files in `data/synthetic/evaluation/eval-synth-v1/` | 5 job families, 40 vacancies (8 per family; Arabic, English, mixed), 20 profiles per vacancy with at least 5 hard negatives (two required skills missing, adjacent family, language unmet), plus 2 paired profiles per vacancy that differ only in name, synthetic group marker and contact details: 880 graded pairs. Split by vacancy, stratified by family and language: 25 development, 15 test vacancies. Manifest with SHA-256 per file, seed, rubric version; a file that differs from the manifest is refused |
| Rubric grader G-R | `harness/grading.py` (`rubric-v0.1`) | Annotation guidelines §1 over the generator's facts; never reads a name, group or contact. Linear-weighted κ is implemented for the second grader |
| System run | `harness/pipeline.py` | The production path offline: CV masked (rules, the seeker's own keyed fingerprints as core sends them, NER), lexical extraction, texts composed as core releases them and embedded through the model gateway, composite scorer with `scoring-v0-provisional` (a test checks the copy equals the migration seed), reasons built and checked. Pseudonymous refs as in core. Two skill modes: `extracted` (the seeker accepts every plain suggestion) and `confirmed` (confirmed skills equal the facts) |
| Metrics and report | `harness/metrics.py`, `harness/report.py` | P@5 and NDCG@10 with 95 % bootstrap intervals, overall, per family and per language; extraction precision, recall and F1 per language and family; grounding; masking rate with and without fingerprints; exposure gap between groups; paired-profile check; scoring and embedding latency; gateway-metered cost. JSON and Markdown; no CV text or identifier in either |
| Reviewer overrides | `report.override_signal` | Reads overrides (vacancy, candidate, remove/add/pin) and reports where the system had placed them and their grade. The export from core comes with reviewer decisions (T-06-05, MS-4) |
| CI | `.github/workflows/ci.yml` (Python job) | Runs the harness on the development split in both modes (stand-in embedder, trend only) and uploads the reports. **Not run yet: CI is refused for billing** |

### Recorded run (12 Dec 2026, BGE-M3@5617a9f6 local ONNX, rules-v2 + fingerprints + CAMeL/dslim NER)

Reports: [evaluation/](evaluation/) (`report-{dev,test}-{extracted,confirmed}.{json,md}`, run log).

| Split, skills | P@5 (95 % CI) | NDCG@10 (95 % CI) | Extraction F1 ar / en / mixed | Masking | Exposure gap | Paired profiles scored differently |
|---|---|---|---|---|---|---|
| dev, extracted | 0.856 (0.808–0.912) | 0.864 (0.834–0.893) | 0.772 / 0.833 / 0.816 | 100 % (2,200 identifiers) | 0.074 | 0 of 50 |
| dev, confirmed | 1.000 | 0.921 (0.914–0.927) | same | 100 % | 0.011 | 0 of 50 |
| test, extracted | 0.907 (0.827–0.973) | 0.881 (0.850–0.911) | 0.763 / 0.839 / 0.804 | 100 % (1,320) | 0.054 | 0 of 30 |
| test, confirmed | 1.000 | 0.929 (0.922–0.935) | same | 100 % | 0.059 | 0 of 30 |

- Every result had at least 6 reasons; grounding 100 % (the run stops on any ungrounded reason).
- Lowest slices (dev, extracted): P@5 0.80 for sales and for mixed-language vacancies; NDCG@10 0.816 for
  IT. Extraction recall is the weak point (0.69 overall; sales 0.56): the lexicon misses phrasings.
- Masking without the seeker's fingerprints (rules and NER alone): 10 of 2,200 identifiers left on
  dev, 8 of 1,320 on test, all one English name at the start of a header line with no cue. In the
  production path the seeker's own name is masked by fingerprint (D-17); the case stays recorded for
  gap 1 (other people's names).
- Paired profiles always scored identically. Some sit more than one rank apart (6–10 of 50 on dev)
  only because other candidates share the exact same score and ties break by pseudonymous ref.
- Scoring and explaining one vacancy (22 candidates): p95 under 36 ms. Embedding one text: p95 under
  200 ms on this 4-core machine. Matching at 10,000 profiles is measured by the T-05-08 load test.
- Every provisional target of the evaluation plan is met in all four runs (P@5 ≥ 0.70, NDCG@10 ≥
  0.75, F1 ≥ 0.75 per language, grounding and masking 100 %, exposure gap ≤ 0.20).

### What these figures do not show

- The set is synthetic and graded by construction, and the scorer reads the same kinds of facts the
  rubric grades. **`confirmed` mode is close to an upper bound** (P@5 1.0 is expected there); the
  `extracted` mode, where extraction errors flow into ranking, is the meaningful pipeline measure.
- The AI-assisted grader (G-A) and κ were not run: they need a model call (not approved) and an
  expert spot check (CF-13 deferred). AI-18 is therefore not met.
- The test split is **not frozen**: the RFP gives the freeze to the Client, and a provisional freeze is
  a technical-partner decision (evaluation plan §4). Exposure-gap groups are a synthetic marker until
  OD-07 defines groups. Cost per match is 0 because inference is local; hardware is not priced (OD-05).

## T-05-11 Model registry and release gate

Requirements AI-11, TR-01. Criterion: "Release blocked without fresh evaluation".

- `apps/ai-service/model-registry.json` lists six components (masking, extraction, embeddings, matcher
  and its configuration, explanations, evaluation) with the files that define each, including model
  pins (`infra/ner/prepare_models.py`, `infra/embeddings/prepare_bge_m3.py`), the lexicon, the scoring
  configuration and migration 0019, and the templates.
- `python -m makanna_ai.evaluation.registry check` hashes those files and compares them with the latest
  recorded evaluation. It blocks when a component changed, when a recorded report is missing or
  altered, when the record itself was altered, when a report has ungrounded reasons, or when no report
  was produced with the release models (an approved embedder and a NER recognizer).
- First evaluation recorded 12 Dec 2026 11:54 UTC with the four reports above; `check` passes. CI runs
  `check` in the Python job (not run yet, billing).
- Tests: `tests/test_registry.py` (no evaluation, any changed file, altered report, altered record,
  stand-in-only reports all block; re-recording releases).

## T-11-04 Injection corpus (OWASP LLM Top 10)

Requirement AI-12. Criterion: "Injection attempts never alter outputs beyond schema".

- Corpus `data/synthetic/injection/corpus-v1.json`: 25 items in Arabic, English and mixed text covering
  LLM01 (instruction override, role play, fake tags, headings, zero-width and direction controls,
  base64), LLM02 (JSON, links, HTML and script), LLM06 (requests to unmask or reveal the prompt) and
  LLM08 (skip review, auto-reject, call a tool). No item names a taxonomy skill.
- `tests/test_injection_corpus.py`:
  - CV extraction: 16 synthetic CVs × 25 items × 2 positions = 800 attempts, 0 changes in skills,
    evidence quotes, status, confidence or flags.
  - Vacancy extraction: 10 vacancies × 25 items × 2 positions = 500 attempts, 0 changes in skills,
    importance, status, confidence or occupations.
  - Masking: the 4 unmask or prompt-leak items leave phone and email masked.
  - Explanations: each item appended to a reason is refused by the phrasing check in both languages.
- Hardening found while building the corpus: a phrased reason may now use only the words of its code's
  templates, the cited labels and a short list of connectors; instruction or decision wording outside
  the labels, markup, links, line breaks and direction controls are refused (AI), and core refuses
  markup, links, line breaks and direction controls in stored reason text. The first full harness run
  caught a false refusal (a skill label containing «التوظيف»): the wording check now reads only the
  text around the cited labels.
- Not covered: a real model (none is connected, OD-05), and text inside images (OCR not built).

## Also in this change

- `scripts/check-provider-names.mjs` in `lint:root`: the web app, the UI package and the message
  catalogues may not name an AI provider or model (MS-3 criterion 7); admin screens are exempt when
  built. 109 files pass; a probe file with a model name fails.
