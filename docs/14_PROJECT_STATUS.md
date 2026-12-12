# 14 · Project Status

_Last updated: 12 Dec 2026 (MS-2 and MS-3 implemented and released to private `main` under D-26 with local evidence only; CI and CodeQL outstanding; not accepted) · Phase 3 approved as working execution baseline with adjustments; **MS-0 authorized** (Prof. Mamdouh, 10 Dec 2026). No external human participation is a dependency; synthetic data throughout. Repository `malenezi/makanna-mvp` created; MS-0 foundation pushed (evidence: `docs/evidence/MS-0/`). **MS-0 approved as working foundation and MS-1 authorized (10 Dec 2026).** Cloud selection deferred until the implementing company is contracted (no provider selected; nothing provisioned). **MS-2 and MS-3 authorized for implementation (11 Dec 2026) under conditions; MS-1 stays open.** No gate approved by the Client yet._

## 1. Designed

| Item | Document | State |
|---|---|---|
| Product context, scope, conflicts (CF-01…CF-11), open decisions (OD-01…OD-26) | 01 | Working baseline (technical partner); not Client-approved |
| Requirements traceability | 02 | Draft |
| Glossary ar/en | 03 | Draft |
| System architecture, data model, workflows | 04 | Draft for Gate 1 |
| Module catalog | 05 | Draft |
| ADR-001…ADR-021 | 06 | All *Proposed* |
| Personas, journeys, information architecture | 07–09 | Draft, not user-tested |
| Design system: Direction A (logo-derived palette, IBM Plex Sans Arabic), tokens, components, ar/en behaviour | 10 | v0.2; Direction A approved 10 Dec 2026 |
| Screen catalog (52 screens) | 11 | Draft |
| Roadmap summary and task register (143 tasks, each assigned to one milestone) | 12–13 | v0.2 |
| CLAUDE.md | root | Draft |
| Strategic alignment review (strategy docs 00, 02, 03, 04) | 15 | Approved as baseline |
| Open decisions: UX impact, resolution gates, provisional assumptions | 16 | Approved as baseline |
| Experience strategy and end-to-end service design | 17 | Approved as baseline |
| Pipeline lifecycle validation (RFP 8 statuses as baseline) | 18 | Approved as baseline |
| Reviewer operating models and configurable permissions | 19 | Approved as baseline |
| Visual direction | 20 | Direction A approved 10 Dec 2026; logo variants outstanding |
| Implementation plan: milestones MS-0…MS-11 with scope, deliverables, dependencies, acceptance, testing, DoD; decisions calendar; environments; go-live; warranty | 21 | v0.2, approved as execution baseline (adjusted 10 Dec 2026) |
| UX validation plan: simulated personas, AI-assisted review, automated, adversarial and accessibility testing (three rounds) | 22 | v0.2 |
| Cloud recommendation (kept in the working repository) | 23 | v0.3; **selection deferred until contracting** |
| Cloud quote request (kept in the working repository) | 24 | On hold, not sent |
| Interactive prototype canvas: visual direction, landing, vacancy file, review workspace, seeker mobile flow (AR/EN) | Design artifact | Design hypothesis; not user-tested (doc 22) |

## 2. Implemented

MS-1 work so far (see `docs/evidence/MS-1/README.md`): design system `@makanna/ui` with Arabic and English components and Storybook visual and accessibility tests (T-02-04…T-02-08); app shell for the four roles with system states (T-02-09); clickable prototype of six journeys in Arabic and English (T-02-11); validation round R1 (T-02-12, `docs/ux/usability-report.md`); discovery deliverables T-00-02…T-00-10 (In Review); preliminary model benchmark on synthetic data (T-05-12, In Review, `docs/ai/model-benchmark-report.md`). Documentation index: `docs/README.md`.

MS-0 foundation in `malenezi/makanna-mvp` (see `docs/evidence/MS-0/README.md`): pnpm/Turborepo monorepo; Next.js web shell (Arabic default, SSR `lang`/`dir`, Direction A tokens, self-hosted IBM Plex Sans Arabic); NestJS core-api (health, RFC 9457 errors, PII-scrubbed logging, foundation migration with append-only audit); FastAPI ai-service (health, problem details); OpenAPI 3.1 contracts; i18n package (six Arabic plural categories, Hijri/Gregorian dates); local Docker stack definition; guard scripts (RTL lint, synthetic fixture scan, secret scan, module generator); CI, CodeQL, CD skeleton, Dependabot; decision log and warranty-log shell. No cloud infrastructure.

## 3. Tested

MS-0 automated checks pass locally (57 TypeScript tests, 5 Python tests, typecheck, lint, build, boundary, RTL, fixture and secret scans); results in the evidence pack. The database migration runs in CI against PostgreSQL 16 + pgvector. Current counts (11 Dec 2026): `packages/ui` 69 unit and accessibility tests, 80 Storybook visual and axe tests, ai-service 16 tests, web 4 unit tests and 3 end-to-end journeys; all CI jobs green (`docs/evidence/MS-1/README.md` §5). Validation round R1 is complete (simulated and automated, `docs/ux/usability-report.md`); a preliminary model benchmark ran on synthetic data. Simulated validation does not replace real-user evidence (CF-12).

## 4. Outstanding

- **D-01 (closed 10 Dec 2026):** repository `malenezi/makanna-mvp` (private, Prof. Mamdouh's personal GitHub account, approved 10 Dec 2026; organizational transfer can be arranged later if required).
- **D-01 addendum (11 Dec 2026):** public copy `malenezi/makanna-mvp-public` (https://github.com/malenezi/makanna-mvp-public), approved by Prof. Mamdouh. It holds sanitized snapshots, one commit per synchronization with `main` and `develop` on the same commit (initial snapshot `59b3859`), for sharing project progress with partners. The private `makanna-mvp` stays the authoritative development repository; the public copy is not developed directly. Left out of the copy: Client strategy (doc 15), cloud costs and vendor comparison (doc 23), the quote request (doc 24), the legal decision pack, payment milestones, licensing-risk wording, the Client's name and the preferred cloud candidate (listed in its `PUBLIC_COPY.md`). Verified 11 Dec 2026: signed-out access to README and docs, 0 broken relative links, CI green on the copy including the secret scan and CodeQL (0 error-level findings). Publication, sync and dependency policy: `docs/governance/REPOSITORY_POLICY.md`.
- **D-02 (deferred):** cloud selection and provisioning wait for the implementing company (doc 23 §12). Not a blocker.
- **D-11 (pending):** branch protection needs GitHub Pro; interim rule is reviewed PRs with green CI and no force-push.
- Full Gate 1 register in four categories: `docs/governance/DECISION_LOG.md`.
- OD-15 employer roles: provisional baseline accepted by Prof. Mamdouh (10 Dec 2026); Client confirmation at Gate 1.
- **F-03 (open, severity 2, R1):** the EM-06 classification card shows skill lists read-only, while the spec lets the HR officer confirm, edit and set importance. Resolution is tracked to MS-4 in T-07-10 (real screen); details in `docs/ux/usability-report.md`.
- Formal decision at Gate 1 on the deferred contractual deliverables CF-12 (real-user usability testing), CF-13 (expert dataset grading), CF-14 (human UAT): accept, defer with date, or reinstate (doc 21 §11). Not removed.
- Legal opinion requested (non-blocking; needed before production defaults, doc 19 §9).
- Logo variants L-1…L-7 (D-10).

## 5. Current blockers

| Blocker | Blocks | Owner | Needed by |
|---|---|---|---|
| Client approval of the scope document | T-00-09 | Client | Gate 1 |

Cloud selection is deferred, not blocking (portable staging covers MS-2).

No human participants, legal opinion or DPIA block any milestone of this stage.

## 6. MS-1 status (10 Dec 2026)

Evidence pack: `docs/evidence/MS-1/README.md`. Register: doc 13 (statuses and §3 evidence lines updated in the same commit).

| Status | MS-1 tasks |
|---|---|
| Completed | T-02-05, T-02-06, T-02-07, T-02-08, T-02-09, T-02-11, T-02-12 |
| In Review (drafts awaiting partner review) | T-00-02, T-00-03, T-00-04, T-00-05, T-00-06, T-00-07, T-00-08 |
| In Review (needs Client or outward action) | T-00-09 (Client approves scope), T-00-10 (legal questions to be sent) |
| In Review | T-02-04 (all seven states covered or marked n/a by design; `docs/evidence/MS-1/component-states.md`) |
| In Review | T-05-12 (option (a) approved; preliminary results in `docs/ai/model-benchmark-report.md`; cost per match and 7B-class models still open) |

MS-0 items still partial (In Progress): T-01-01, T-01-03, T-01-04, T-01-06, T-01-08, T-01-09, T-02-02, T-02-03, T-02-10, T-02-13.

**Open verification exception (D-13):** PRs 33–44 were merged into `develop` on 11 Dec 2026 on local verification only, because GitHub Actions refuses all jobs for billing. Required CI has **not** run on this code; it must pass on `develop` before any `main` change or public sync (`docs/evidence/MS-3/ci-verification-exception-2026-12-11.md`).

**Open verification exception (D-14):** PRs 45 (AI privacy hardening) and 46 (CV text extraction) were merged into `develop` on 11 Dec 2026 on local verification only, for the same billing reason. Required CI, CodeQL, secret scanning and SBOM/licence checks have **not** run on this code (`docs/evidence/MS-3/ci-verification-exception-2026-12-11-b.md`).

**Open verification exception (D-18):** PR 48 (CV processing between core and the AI service, T-06-02 slice A) was merged into `develop` on 11 Dec 2026 after review, on local verification only, for the same billing reason. CI, CodeQL, secret scanning and SBOM/licence checks must rerun once billing is restored. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-11-c.md`.

**Open verification exception (D-21):** PRs 49 to 57 (real ClamAV, skill and vacancy extraction, NER, embeddings, matcher, explanations, evaluation harness, privacy gaps, OCR) were merged into `develop` on 12 Dec 2026 (`61a61bb`) on Prof. Mamdouh's authorization and local verification only, for the same billing reason. The ten licence exceptions approved in D-22 and the name-part fingerprints decided in D-23 are included. CI, CodeQL, secret scanning and SBOM/licence checks must rerun once billing is restored; the `develop`→`main` promotion (PR 58) later went ahead under D-26. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-12.md`.

**Release of 12 Dec 2026 (D-26):** on Prof. Mamdouh's authorization (15:50 UTC), PRs 60, 59, 61 and 62 were merged into `develop`, the release was validated locally (`docs/evidence/closure/final-validation-2026-12-12.md`), PR 58 promoted it to private `main`, and the public copy was synchronized as sync 4 after the confidentiality review. **CI and CodeQL have not run on any of it** (billing); D-13, D-14, D-18, D-21 and D-26 stay open until they pass. MS-2 and MS-3 are implemented with local evidence for every criterion, and are **not accepted**: `docs/evidence/MS-2/acceptance-matrix.md`, `docs/evidence/MS-3/acceptance-matrix.md`, closure report `docs/evidence/closure/ms2-ms3-closure-report.md`.

**Public copy (D-15):** sync 4 represents the 12 Dec 2026 release; the exact commits are in `docs/governance/SYNC_LOG.md`. Policy: `docs/governance/REPOSITORY_POLICY.md` §3.

**T-05-07 embeddings (12 Dec 2026, In Review, local evidence only):** profile, vacancy and reference-skill vectors with BGE-M3 (pinned revision, local ONNX, no provider call), HNSW indexes, purge on matching withdrawal and vacancy closure. Evidence `docs/evidence/MS-3/embeddings-t-05-07.md`.

**T-05-08 matcher (12 Dec 2026, In Review, local evidence only):** deterministic composite scorer with a feature allow-list, eligibility checks evaluated and logged (flag-only until the Client decides, Prof. Mamdouh 12 Dec), recall and match runs; 10,000 synthetic profiles p95 1.11 s per run. Evidence `docs/evidence/MS-3/matcher-t-05-08.md`.

**T-05-09 explanations (12 Dec 2026, In Review, local evidence only):** every scored result carries at least three reasons from Arabic and English templates (`reasons-v1`), grounded twice (AI service and core) against the skills released for that seeker; optional model phrasing built but off. Live run on 10,010 synthetic profiles: 4,000 results with 7–8 reasons each, 0 ungrounded citations, p95 1.07 s per run. Evidence `docs/evidence/MS-3/explanations-t-05-09.md`.

**T-05-10 harness, T-05-11 registry, T-11-04 injection corpus (12 Dec 2026, In Review, local evidence only):** synthetic reference set (40 vacancies, 880 graded pairs, 5 families); recorded run with local BGE-M3 and NER meets every provisional target (extracted skills: P@5 0.856 dev, 0.907 test; NDCG@10 0.864, 0.881; masking 100 %; paired profiles scored identically); release gate blocks any change to a model, configuration, lexicon or template until the harness is re-run and recorded; 25-item injection corpus placed 1,300 times changed no output. G-A grader, κ and the test-split freeze stay open (CF-13, technical partner, Client). Evidence `docs/evidence/MS-3/harness-registry-injection.md`. Next: privacy gaps, load limits, CV processing time metric, OCR.

**Privacy gaps 4–7, ingestion limits under load, T-06-02 SLA metric (12 Dec 2026, PR 57, local evidence only):** masking `rules-v3` catches spelled-out and split phone numbers and "at/dot" emails; the cost meter keeps a durable, checksummed ledger shared by workers and refuses calls when it cannot be trusted; a cost stop fails closed, is audited (`ai_cost.limit_reached`), alerted on the outbox and never retried (what follows is a decision); at most 4 extraction workers run per instance, `INGEST_BUSY` is retried by core; a 200-file burst peaked at 4 workers and 164 MB with no unexpected outcome, and time and memory limits tripped cleanly under load; CV processing duration is stored and emitted as `cv_processing_sla` (T-06-02 now In Review). Evidence `docs/evidence/MS-3/load-limits-and-cv-sla.md`, `ai-privacy-controls.md`. Next: harness re-run for `rules-v3`, OCR.

**Arabic and English OCR (12 Dec 2026, PR 57, local evidence only):** scanned PDFs are now read by Tesseract 5 with pinned ara/eng data inside the limited worker; missing or altered data, engine errors and low confidence fail closed (CV stays `unsupported_scanned`); OCR text is marked `ocr:page:N` and its skill suggestions `ocr_text`. On 90 synthetic scanned CVs: all read, word recall 0.974, skills identical to the text path in 89/90. Three surnames stayed unmasked in the first run when OCR misread the first name; with name-part fingerprints (D-23, decided 12 Dec) the rerun left 0 of 360 identifiers unmasked. Evidence `docs/evidence/MS-3/ocr-arabic-english.md`.

**Next recommended task:** when GitHub Actions runs again, run CI and CodeQL on `develop` and `main` and close exceptions D-13, D-14, D-18, D-21 and D-26 (fixes through pull requests). Then MS-4 (review workspace, T-06-04) once authorized; acceptance of MS-1, MS-2 and MS-3 remains with Prof. Mamdouh and Gate 1.

## 7. Blueprint consistency review (10 Dec 2026)

| Question | Result | Evidence / gap |
|---|---|---|
| Does the architecture satisfy the RFP? | Yes at blueprint level | Follows RFP §4 baseline (modular monolith + AI service, PostgreSQL/pgvector, Keycloak, Valkey, in-Kingdom). Deviations are explicit ADRs: one Next.js app for four experiences (ADR-003), Drizzle ORM (ADR-006). Needs Gate 1 approval. |
| Are all major requirements mapped to modules? | Yes | Every C1–C10 item, BR-01–08, AI-01–18, N1–N14, SEC-01–06, UX-01–06 has a module in doc 02. |
| Are modules reflected in journeys? | Yes | Each P0 module appears in ≥ 1 journey. M12 audit and M14 ports are cross-cutting by design. |
| Are journeys reflected in the screen catalog? | Yes | Doc 11 §6 maps all 20 journeys to screens; every screen ID is defined (automated check). |
| Does the design system support Arabic and English? | Yes, provisionally | SSR direction, logical CSS, bidi isolation, plurals, Hijri option, AUI copy rules. Palette and typeface await OD-09. |
| Are screen specs implementable? | Mostly | Offer fields (EM-10/SK-09) and indicator definitions wait for A1 (OD-03, OD-04). |
| Are tasks granular enough? | Yes | 143 tasks (Phase 3), each scoped to one Claude Code session with acceptance criteria. Every requirement in doc 02 is referenced by ≥ 1 task (automated check). |
| Are dependencies and acceptance criteria clear? | Yes | Every task lists dependencies and testable acceptance. Blocked tasks name their blocker. |
| Can a new session work from CLAUDE.md alone? | Yes for orientation | CLAUDE.md states rules, stack, conventions, sources and task-selection procedure, and points to the detailed docs. |
| Diagrams | All 15 Mermaid diagrams parse (checked with mermaid 11). |

Known limits of this review: the four older screen inventories and the sibling strategy documents (00, 02, 03, 04) were not read. Only the RFP v2 and the technical/product reference were used, as instructed. No user research has been done, so the personas are hypotheses.

## 8. Phase 2 consistency review (10 Dec 2026)

| Check | Result |
|---|---|
| Strategy findings conflict with RFP? | No overrides. Strategy-only items labelled `[PROPOSED]` or out of MVP (doc 15 §3) |
| Every OD classified with a gate and provisional assumption? | Yes, OD-01…OD-26 (doc 16) |
| Lifecycle validated against all journeys? | 15 scenarios walked (doc 18 §6); two gaps raised as OD-25, OD-26 |
| Reviewer models configurable without redesign? | Yes: same workspace, scope and labels by setting (doc 19 §6); permission matrix and RLS task T-06-14 |
| AI provider / taxonomy named in non-admin UI? | No (doc 17 §8; prototype shows only "automated match reviewed by a specialist") |
| Screens referenced in docs 17–19 exist in doc 11? | Yes (automated check) |
| New tasks reference defined requirements, screens and dependencies? | Yes (automated check) |
| Arabic copy rules in prototype | Masdar buttons, imperative hints, no «تم + مصدر», «تعذّر» for errors, Latin digits |
| Phase 1 gap found and fixed | RFP features X2–X12 (environments, monitoring, tests, load, pen test, AI evaluation, UAT, go-live, handover, reporting, warranty) were missing from doc 02. Added, and mapped to tasks; new tasks T-11-13 (UAT and go-live) and T-11-14 (reporting and warranty) |
| Not yet validated | No usability tests; strategy documents read selectively (doc 15 §1); visual direction not approved |

## 9. Phase 3 consistency review (10 Dec 2026)

| Check | Result |
|---|---|
| Every task assigned to exactly one milestone | Yes, 143 of 143 (automated) |
| Any task depends on a task in a later milestone | No (automated) |
| Every requirement (doc 02, including X1–X12) covered by ≥ 1 task | Yes (automated) |
| Every screen, journey and OD reference defined | Yes (automated) |
| RFP gates and their evidence preserved | Gate 1 wk 5 (MS-1), Gate 2 wk 13 (MS-4), Gate 3 wk 37 (MS-10) |
| RFP delivery phases 1–8 and three increments mapped | Yes (doc 21 §2) |
| Staging available for week-11 journeys and Gate 2 cost measurement | Yes, staging in MS-2 by week 8 (was MS-7 in v0.1, corrected) |
| Decisions resolved before affected modules | Calendar in doc 21 §4; fallback rule: all options as configuration, none enabled |
| OD-25, OD-26 kept open with implications | Yes (doc 18 §9); no behaviour built until decided |
| UX validation before production readiness | Three simulated and automated rounds (doc 22 v0.2); no human dependency; R3 targets are MS-9 acceptance criteria |
| Known schedule risk | Gate 1 hosting decision relies on a preliminary benchmark (doc 21 R-03) |
| Diagrams parse | 20 of 20 |

## 10. MS-2 and MS-3 progress (authorized 11 Dec 2026)

Plan, conditions and the 13 acceptance criteria: `docs/evidence/MS-2/execution-plan.md` (D-12). Authorization to build is not Client scope approval or Gate 1 sign-off. A passing CI pipeline alone is not product acceptance.

| Increment | Tasks | State |
|---|---|---|
| 1. Identity, tenancy, audit | T-03-01…T-03-10, T-04-01, T-04-02, T-10-01, T-11-01 | In Review: all tasks In Review; report `docs/evidence/MS-2/increment-1-report.md` |
| 2. Employer and seeker journeys | T-04-03…T-04-11, T-11-03 | In Review: T-04-03…T-04-11 In Review, T-11-03 blocked (hosting); screens built early as a journey dependency and still owned by MS-4 (T-07-01 In Review, T-07-02/03/04/07/08/09/10 In Progress, report §7); report `docs/evidence/MS-2/increment-2-report.md`; technical review `docs/evidence/MS-2/increment-2-review.md` with fixes in PR 40; not complete until merged with green CI; PRs 33–40 wait for CI (Actions billing), none merged |
| 3. AI pipeline v0 and staging | T-05-01…T-05-11, T-11-04, T-11-06, T-11-07 | In Progress: design `docs/evidence/MS-3/increment-3-design.md` for review; T-05-01 In Progress (PR 41); provisional weights and thresholds are configuration, not policy; CV erasure on `cv_processing` withdrawal built as a proposed policy pending Gate 1 (R-6, `docs/evidence/MS-3/cv-erasure-on-withdrawal.md`); real model inference not yet validated; T-05-01 In Review (contract tests pass locally, CI pending under D-13); T-05-02 gateway and T-05-03 masking In Progress, hardened (`docs/evidence/MS-3/ai-privacy-controls.md`); T-05-04 ingestion In Progress (PDF/DOCX text, mandatory scan, validation, time and memory limits, scanned PDFs marked unsupported; outstanding: OCR as a separate capability, real ClamAV verification, orchestration T-06-02, limits under load; `docs/evidence/MS-3/ingestion-t-05-04.md`); T-06-02 CV processing slice A In Progress (core ↔ AI scan, extraction and masking with consent re-checked at every step, keyed fingerprints instead of identifiers (D-17), worker; reviewed and merged under D-18 (local checks only, CI pending); skills with spans need T-05-05; `docs/evidence/MS-3/cv-processing-t-06-02.md`); OCR to be built late in MS-3 (D-16); real ClamAV engine integrated with test signatures, fail-closed in every case without a trustworthy verdict (PR 49, `docs/evidence/MS-3/clamav-pr-49.md`; official signatures from database.clamav.net passed 14 of 14 checks in a local run on 12 Dec, `docs/evidence/MS-3/clamav-official-signatures-2026-12-12.md`; staging host run still open); NER for masking: pinned Arabic and English models through an ONNX adapter, measured locally on synthetic data (`docs/evidence/MS-3/ner-masking-2026-12-12.md`), privacy gap 1 open until CF-13; T-05-05 skill extraction In Review (evidence spans, stated/inferred, rule confidence, review flags, seeker accept/dismiss, pluggable NER; local checks only; `docs/evidence/MS-3/skill-extraction-t-05-05.md`); T-05-06 vacancy extraction In Review (required vs preferred never guessed, top-3 occupation suggestions with confidence and reasons, provenance check for extracted skills; local checks only; `docs/evidence/MS-3/vacancy-extraction-t-05-06.md`); MS-3 acceptance matrix `docs/evidence/MS-3/acceptance-matrix.md`: MS-3 open, no criterion accepted |

| Criterion | State | Evidence |
|---|---|---|
| A-1 permission matrix, all operations × roles | Met in tests for every current operation; grows with each operation (T-03-08 In Review) | `permission-matrix.generated.test.ts` |
| A-2 cross-tenant isolation (API and SQL) | Met in tests for current tenant tables; grows with each table (T-03-07, T-03-09 In Review) | `tenancy.int.test.ts` |
| A-3 OTP rules and admin TOTP | Met in tests on a real Keycloak 26 and in the browser journeys (T-03-01…T-03-05 In Review) | `OtpRulesTest`, `infra/keycloak/e2e/otp-flow.test.mjs` (CI job `keycloak`) |
| A-4 audit tamper detection | Met in tests (T-04-01 In Review) | `docs/evidence/MS-2/README.md`; `audit.int.test.ts` |
| A-5 consent before processing | Implemented: upload guard, database gate, consent re-checked at every AI step and at storage; CV deletion on withdrawal is a proposed policy (Gate 1); not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-6 publish only by activated establishments | Met, subject to the final review evidence and green CI (pending, rejected, suspended; pending also via SQL) | `vacancies.int.test.ts`, `increment2.spec.ts` |
| A-7 masking before any model call | Implemented; local evidence (54-case set 100 %, harness masking 1.000, OCR 0 of 360 identifiers left); not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-8 deterministic, explained ranking | Implemented; local evidence (determinism tests, 0 ungrounded reasons in 4,000 live results); not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-9 no protected attributes as features | Implemented: no fields, API refuses them, matcher allow-list, harness paired profiles 0 of 80 differ; not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-10 injection resilience | Implemented; local evidence (25-item corpus, 0 changed outputs); real generative model not covered (OD-05); not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-11 harness metrics reported | Implemented; recorded local run with real local models (P@5 0.856 dev / 0.907 test); cost per match needs OD-05; not CI-verified | `docs/evidence/MS-2/acceptance-matrix.md` |
| A-12 portable staging deploy and rollback | Built; demonstrated locally (deploy, 11 smoke checks, 7 journeys, one-step and automatic rollback, unsigned archive refused, `tofu validate` and contract tests); outstanding until `cd.yml` runs on `main` in GitHub Actions | `docs/evidence/MS-2/portable-staging.md` |
| A-13 recorded ar/en end-to-end demo | Increment 1 recorded in CI; increment 2 evidence recorded locally, pending verification; increment 3 ranked list for one vacancy (D-25): admin read-only screen, journey passed locally against portable staging (ar/en, axe), pending CI | CI artifact `increment-journeys`; `apps/web/e2e-journeys/`; `docs/evidence/MS-3/ranked-list-admin.md` |
