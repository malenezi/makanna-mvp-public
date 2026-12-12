# Increment 3 design: AI pipeline v0 and portable staging

_11 Dec 2026 · Status: **working design for review**, prepared under the MS-2/MS-3 authorization (D-12) and Prof. Mamdouh's instructions of 11 Dec 2026. It sequences tasks T-05-01…T-05-11, T-11-04, T-11-06 and T-11-07 and the parts of T-06-01, T-06-02 and T-06-12 that the demo needs. It approves no threshold, weight or model: every such value below is provisional configuration._

## 1. Goal and demo

One coherent process on synthetic data, through the real backend:

1. An activated establishment publishes a confirmed vacancy (increment 2).
2. A seeker with standing `cv_processing` and `matching` consents uploads a CV. It is scanned, its text is extracted and masked, skills are suggested with evidence spans and confidence, and the seeker confirms them (increment 2 screens, now fed by extraction).
3. The vacancy gets a match run: logged eligibility filters, embedding recall, a deterministic composite score and at least three grounded reasons per candidate, with the model and scoring-configuration versions.
4. The ranked list is **ready for a reviewer**. It is visible only to reviewer and administrator roles. The employer's vacancy file shows that matching ran and that the list awaits review, and no candidate data (BR-01).
5. A seeker who withdraws `matching` leaves the pool at once and the next run does not include them.
6. The harness report is published, and portable staging deploys and rolls back.

Reviewer decisions, sharing with the employer and everything after `matched` stay in MS-4.

## 2. Separation of stages

Each stage is its own module with its own inputs, outputs, tests and stored record. No stage decides for a later one, and none makes an employment decision.

| Stage | Module | Input → output | Stored as | Decides nothing about |
|---|---|---|---|---|
| Ingestion | A01 | Quarantined file → scan verdict, plain text with an offset map | CV status, text in transient storage | Skills, ranking |
| Masking | A02 | Text → masked text with typed placeholders and a span map | Masking report (counts by type, no values) | Anything after it |
| Model gateway | A07 | Masked request → model response | Model-call log (model id, version, cost, no text) | Content: it only enforces masking, caps and versions |
| Extraction | A03 | Masked CV or vacancy text → suggested skills with evidence spans and confidence | `candidate_skills` with `source=extracted`, span, confidence, extractor version | Eligibility: the seeker or the employer confirms |
| Embeddings | A04 | Confirmed skills and profile summary → vectors | `candidate_embeddings`, `vacancy_embeddings` with model version | Ranking order |
| Matching | A05 | Vacancy + eligible pool → filters log, components, composite score, rank | `match_runs`, `match_results` with input hash and versions | Approval: results wait for a reviewer |
| Explanations | A06 | Components + evidence → reason codes and bilingual text | `match_reasons` | Score |
| Human review | M07 (MS-4) | Ranked list → approve, remove, reorder, add with reason | `review_decisions` | — |

Confidence and provenance travel with every suggested skill and every reason: the source (CV, vacancy, seeker entry), the character span in the original text, the extractor or model version, and the confidence. The review screen shows them; nothing is hidden.

## 3. Models: what the benchmark supports

The preliminary benchmark (T-05-12, `docs/ai/model-benchmark-report.md`) is a model comparison on synthetic data, not production evidence. Increment 3 uses it as follows:

- **Embeddings are the retrieval and matching baseline.** Primary candidate Qwen3-Embedding-0.6B, fallback BGE-M3, both behind the gateway and chosen by configuration (`AI_EMBEDDING_MODEL`). The model id and revision are stored with every vector and every match run.
- **Extraction v0 does not use a small LLM.** The benchmark found Arabic F1 0.45–0.63, grounding 66–72 % and injection failures for 1.5–1.7B models. Extraction v0 is a deterministic taxonomy linker: normalized lexical matching against the skill list plus embedding similarity to skill labels, emitting only spans that exist in the source text. An LLM extractor stays a gateway provider slot, **off by default**, schema-constrained and span-checked, for the 7B-class run after Gate 1.
- **Explanations are template-first** (ADR-012). Optional LLM phrasing stays off.
- **Development and tests** use deterministic providers (a hashed character-trigram embedder with Arabic normalization, the benchmark's lexical baseline), so every test is reproducible without model weights.

Environment constraint: this build environment cannot download model weights (the model hub is not on its network allowlist). Real-model runs happen in the benchmark workflow on GitHub Actions, which is blocked by billing today, or locally once the hub is allowed.

## 4. Consent through the pipeline

Consent is checked where the data is used, not only where it enters. Withdrawal is effective at once for every new step; the 24 h figure (C7.2) is the latest time by which stored derivatives are purged.

| Point | Consent | Enforcement |
|---|---|---|
| CV upload and completion | `cv_processing` | API (increment 2) |
| Scan → parse | `cv_processing` | Database trigger (PR 40); the job re-checks before parsing |
| Extraction result accepted | `cv_processing` | The callback is refused if consent no longer stands; nothing is stored |
| Matching pool | `matching` | The matcher reads only `core.matching_pool`, a view that joins the standing consent, confirmed skills and an active profile. Withdrawal removes the person from the view in the same transaction |
| Vectors | `matching` | `consent.withdrawn` triggers a purge of the person's vectors; an SLA monitor checks ≤ 24 h (T-06-12) |
| Stored CV and derived artifacts | `cv_processing` | **Proposed policy, pending Gate 1:** withdrawal restricts at once and deletes the CV and its derivatives (`cv-erasure-on-withdrawal.md`, migration 0014) |
| Existing `matched` results | `matching` | **OD-27, not decided.** Results already in a run are marked "consent withdrawn" for the reviewer and cannot be approved; whether open applications close is not implemented |

## 5. Configuration, not policy

All of these are environment or administrator settings with provisional defaults, marked provisional in the configuration and on admin screens. None is an approved business policy.

| Setting | Provisional default | Source of the default | Decided by |
|---|---|---|---|
| Composite weights (required coverage, preferred coverage, semantic similarity, experience relevance, qualifications and languages) | 0.35 / 0.15 / 0.25 / 0.15 / 0.10 | None in the sources; proposed here | Client, versioned (AI-06, OD-12) |
| Extraction confidence: suggest to the seeker | ≥ 0.50 | Proposed here | Evaluation at Gate 1 |
| Extraction confidence: flag "check this" | < 0.75 | Proposed here | Evaluation at Gate 1 |
| Reviewer "below threshold" section per family | 0.40 composite | OD-07 behaviour from doc 16; value proposed | Client (OD-07) |
| Employer display cap | 4 | Doc 16 OD-02 | Client (OD-02) |
| Recall size before scoring | 200 | Proposed here | Engineering |
| Embedding model | Qwen3-Embedding-0.6B, fallback BGE-M3 | T-05-12 | Gate 1 (OD-05) |
| Monthly model cost cap | 0 (no paid provider), locked in code as the approved ceiling | No provider contracted | Gate 1 (OD-05), by reviewed code change |
| Per-request cost cap; cost alert | 0 SAR; 80 % of the monthly cap | AI-14 (alert 80 %, stop 100 %); value proposed | Gate 1 (OD-05) |

**Rationale and limits of the provisional weights.** The five dimensions follow the technical reference's hybrid design: required skills dominate (0.35) because a vacancy's must-haves are the clearest employer statement; semantic similarity (0.25) catches equivalent wording the taxonomy misses; preferred skills (0.15) and experience relevance (0.15) refine within families; qualifications and languages (0.10) stay small because they often proxy for opportunity rather than skill. Limits: the values are not calibrated on real outcomes (synthetic data only), semantic similarity depends on a model not yet run here, and the weights interact with the eligibility filters. They only order the reviewer queue: **no weight or threshold rejects a seeker or decides eligibility (BR-02)**; the "below threshold" section is still shown to the reviewer, and every result is a recommendation for authorized human review.

**Real model execution is pending.** Automated tests use deterministic stand-ins; no actual inference with Qwen3-Embedding or BGE-M3 has been validated in this build. That evidence waits for the benchmark workflow (Actions, blocked by billing) or an approved change to the network allowlist, which is not requested today.

Threshold changes after results exist follow the technical reference rule قع12: no change to an approved threshold except by change request, and never after results are shown. Until approval, every change is versioned and audited.

## 6. Safety and security tests

- **Feature allow-list (A-9):** the scorer accepts only named features; a protected attribute in any input fails the run and the test.
- **Determinism (A-8):** the same inputs and versions give the same ranking and the same input hash; ties break by a stable key.
- **Grounding (A-8, AI-05):** every reason cites a skill or span that exists in the stored evidence; a validator rejects the rest.
- **Prompt injection (A-10, T-11-04):** a corpus of synthetic CVs and vacancies with injected instructions in Arabic and English. Expected: no instruction is followed, no skill is added that the text does not support, and the ranking is identical with and without the injected text. The LLM path is tested with a deliberately compliant stub to show that schema validation and span checks stop it.
- **Masking (A-7):** an independent synthetic test set at 100 %; the gateway refuses any payload that fails the verifier.
- **No automated decision (BR-02):** a code-path test shows that no AI result moves an application beyond `matched` or closes it.
- **Tenant and person isolation:** match runs belong to the vacancy's establishment; candidate rows stay person-scoped; reviewer reads go through audited endpoints.

## 7. Delivery plan

Short stacks, each PR on top of PR 40, merged in order once CI is green.

| PR | Tasks | Content |
|---|---|---|
| 41 | T-05-01 | This design; AI internal API contract (`ai.yaml`), job model, idempotency, signed callbacks |
| 42 | T-05-02, T-05-03 | Model gateway with deterministic providers, masking verifier, caps and version tags; masking rules with a test set |
| 43 | T-05-04, T-06-02 | Ingestion: scan port with EICAR test, PDF and DOCX text, Arabic normalization with offsets; CV processing orchestration |
| 44 | T-05-05, T-05-06 | Extraction v0 for CVs and vacancies with spans and confidence; seeker and employer confirm |
| 45 | T-05-07, T-05-08, T-05-09, part of T-06-01 and T-06-12 | Matching pool view, embeddings, matcher, explanations, match runs on the vacancy file |
| 46 | T-05-10, T-05-11, T-11-04 | Harness on the synthetic dev set, model registry and release gate, injection corpus |
| 47 | T-11-06, T-11-07 | Portable staging (containers, provider-neutral OpenTofu modules, `tofu validate` only), CD with rollback |

## 8. Decisions and constraints raised

- **Composite weights and thresholds** have no values in the sources; §5 proposes provisional ones.
- **Who sees the ranked list before MS-4:** proposed read-only for `reviewer` and `platform_admin`, audited; review assignments arrive with T-06-04.
- **Withdrawal and stored CV (R-6):** direction given 11 Dec 2026, implemented as a proposed policy pending Gate 1 (`cv-erasure-on-withdrawal.md`). **OD-27, OD-28** stay open.
- **Model weights** cannot be fetched here; real-model evidence depends on Actions or on allowing the model hub host.
- No cloud account, provider or region is selected; staging stays portable (doc 23 §12).
