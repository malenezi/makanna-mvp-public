# Embeddings A04 (T-05-07, 12 Dec 2026)

**Evidence level: local runs on synthetic data in the build container, not CI.** GitHub Actions still refuses every job for billing; the checks below must rerun in CI before T-05-07 can be marked Completed.

Task (doc 13): "Embeddings A04 for profiles, vacancies, skills; pgvector writes; purge API". Criterion: "HNSW index; purge removes vectors". Requirements C4.1, C7.2.

## Model

| | |
|---|---|
| Model | BAAI/bge-m3, the ONNX export published in the model repository (`onnx/`) |
| Revision | `5617a9f61b028005a4858fdac845db406aefb181` |
| Licence | MIT; tokenizer library `sentencepiece` 0.2.x, Apache-2.0, no dependencies |
| Files and SHA-256 | `model.onnx` `f8425123…f24435b`, `model.onnx_data` `1eebfb28…798416b4` (equals Hugging Face's published hash), `Constant_7_attr__value` `cdf16f72…7fb5906`, `sentencepiece.bpe.model` `cfc8146a…0db2865` (equals the published hash) |
| Preparation | `infra/embeddings/prepare_bge_m3.py` (standard library only): downloads the four files at the pinned revision, refuses any hash mismatch, writes the manifest. No conversion. A second run from scratch reproduced the directory byte for byte |
| Output | `sentence_embedding`, 1024 dimensions, normalized CLS pooling (the model's own pooling configuration) |
| Runtime | ONNX Runtime on the CPU, 2 threads, in-process. No provider call, no network at inference |

The user approved fetching pinned, hash-checked model files and running them locally on synthetic data at no cost (12 Dec 2026, 08:44 UTC). This is not the OD-05 model decision: OD-05 picks between the Gate 1 candidates (Qwen3-Embedding-0.6B and BGE-M3). Both produce 1024 dimensions, so the vector columns fit either; a model of another size needs a migration. Qwen3-Embedding-0.6B is in the approved list at its benchmarked revision but is refused at start-up with `EMBEDDING_TOKENIZER_NOT_BUILT` until its byte-level BPE tokenizer is written and checked the same way.

**Tokenizer parity.** The SentencePiece (XLM-R) tokenizer in `makanna_ai/embeddings/local.py` was compared with the reference `tokenizers` implementation on 191 synthetic texts (Arabic, English, mixed, diacritics, direction marks): 10,340 tokens, 0 mismatches. The reference library is not a product dependency.

**Load and speed (container CPU).** Model load 4.5 s; 5 short texts in 0.23 s.

## What is embedded, and what never is

| Subject | Input (all from core, on a signed call) | Owner | Exists while |
|---|---|---|---|
| Seeker profile | Arabic and English labels of the **confirmed** skills | M03, `core.candidate_embeddings`, person policy | Matching consent granted and skills confirmed |
| Vacancy | Confirmed occupation, required and preferred skills (labels), and the title, which the AI service masks | M04, `core.vacancy_embeddings`, tenant policy | Vacancy published and confirmed; deleted on close |
| Reference skill | Arabic and English label | M06, `core.skill_embeddings`, read by all roles, written by system jobs only | Kept per taxonomy version (a retired version can be published again) |

No CV text, profile free text or identifier is an input. Every model call goes through the gateway, which re-verifies masking and records the call without text. Each vector is stored with the model, revision, provider, input format and the hash of the input it was made from; core refuses a vector whose input changed meanwhile (409 `EMBEDDING_NOT_ALLOWED`). Audit entries carry ids, counts and model versions, never vectors.

**Purge (C7.2).** A `matching` withdrawal deletes every vector of that person and cancels open embedding jobs, audited with the count (`candidate.embeddings_purged`). Closing a vacancy deletes its vectors (`vacancy.embeddings_purged`). Data-subject erasure across all stores is T-04-12; `CandidateEmbeddingService.purge(userId, 'erasure')` is the entry point it will call.

**Indexes.** HNSW with cosine distance on all three tables. The integration test checks the planner uses `candidate_embeddings_hnsw` for a nearest-neighbour query.

## Tests (local)

- AI service: `tests/test_embeddings.py` (18, one with the real model): approved models only, manifest and hash checks, tokenizer, deterministic text composition, masking of the title, gateway path, refusals mapped to stable codes, skills page by page with the page hash. Full AI suite: see the PR.
- Core: `test/embedding-domain.test.ts` (5: order-independent input hash, unit-length 1024 finite numbers, names, no value echoed); `test/integration/embeddings.int.test.ts` (15): no vector without matching consent; signed input of labels only; stale or malformed vectors refused; row-level security between persons and between establishments; HNSW used; skill edit makes a late vector stale; withdrawal purges and cancels; vacancy publish, store, close and purge; reference skills paged, stored, readable by every role and writable by system only; superseded jobs refused. Tenancy harness updated (`core.vacancy_embeddings` fixture; person-owned and platform tables registered).

## Live run (real core, worker and AI service, BGE-M3)

Script: `/tmp/evidence/ms3-t0507/live-t0507.cjs` (synthetic data; not committed). Four seekers (accounting, HR, IT, logistics skills) with matching consent and confirmed skills; three published vacancies. All seven vectors were stored within 2 s of the last publication, each recorded as `local-onnx:BAAI/bge-m3@5617a9f6… (embedding-input-v1)`.

Cosine similarity, vacancy × seeker:

| Vacancy | accounting | hr | it | logistics |
|---|---|---|---|---|
| Accountant (`acc.accountant`; the title held a synthetic person name) | **0.836** | 0.662 | 0.674 | 0.663 |
| Payroll officer | 0.647 | **0.853** | 0.619 | 0.663 |
| IT support technician | 0.670 | 0.626 | **0.829** | 0.670 |

Each vacancy is closest to the seeker with the matching skills, by 0.16 to 0.19. The accountant vacancy's job result reports `{"PERSON": 1}` masked in the title before embedding. After the accounting seeker withdrew matching consent, their vector was gone; after the accountant vacancy closed, its vector was gone. Earlier embedding jobs superseded by a newer request were cancelled (`SUPERSEDED`), not run twice.

Reference skills: the worker requested the published version's skill vectors at start; 30 of 30 were stored in one page. Nearest neighbours (`skill-neighbours.txt` in the run folder) show the limit of single-label embeddings: related skills score 0.78–0.88 (warehouse ↔ inventory 0.882, Windows Server ↔ network 0.850), but unrelated pairs also score high (bank reconciliation ↔ negotiation 0.794, CRM ↔ network administration 0.831). **The matcher must not treat skill-to-skill similarity as evidence of a skill on its own**: T-05-08 uses exact confirmed skills first and, at most, related-skill partial credit above a configured threshold that the evaluation harness (T-05-10) calibrates.

## Limits and open items

- Local evidence only; CI, CodeQL, secret scanning, SBOM and licence checks have not run on this code.
- Similarity figures come from a few synthetic profiles; they show the pipeline works, not matching quality. Quality is measured by the harness (T-05-10) and, independently, CF-13 (deferred).
- OD-05 still picks the production model. Qwen3-Embedding-0.6B needs its tokenizer before it can run.
- Re-embedding when the model changes: vectors are keyed by model and revision, so both can coexist; a re-embedding job for all subjects arrives with the model registry (T-05-11).
- A stale vector stays until the next request when skills are edited without confirming, or a published vacancy changes; the matcher compares the stored input hash with the current input before use (T-05-08).
