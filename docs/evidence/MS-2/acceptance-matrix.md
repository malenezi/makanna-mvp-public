# MS-2 and MS-3 criteria A-1 to A-13: acceptance matrix (living record)

Updated 12 Dec 2026, after the release (D-26). **Neither milestone is accepted.** Criteria are quoted from `execution-plan.md` §2 as approved and are not lowered or reinterpreted here. Doc 21 MS-3 criteria and deliverables have their own matrix: `docs/evidence/MS-3/acceptance-matrix.md`.

How to read the evidence columns:

- **Implemented**: code and tests exist on `develop` and private `main` (PRs 23–62, released 12 Dec 2026 under D-26).
- **Local evidence**: checks run in the build environment. It is not CI evidence.
- **CI evidence**: GitHub Actions results. Actions has refused every job since 11 Dec 2026, about 08:49 UTC (billing); only work merged before then (PRs 23–32) has CI runs. PRs 33–62 were merged under exceptions D-13, D-14, D-18, D-21 and D-26; on 12 Dec 2026 Prof. Mamdouh authorized the promotion to `main` and the public sync before CI (D-26). The full CI, CodeQL, secret scan, SBOM and licence checks are still owed.
- **Final acceptance**: stays "Not accepted" until Prof. Mamdouh accepts the criterion.

| ID | Criterion and measure | Implemented | Local evidence | CI evidence | Remaining | Final acceptance |
|---|---|---|---|---|---|---|
| A-1 | Every API operation checked for every role: generated permission-matrix test covers 100 % of operations × roles | Yes; grows with each operation | `permission-matrix.generated.test.ts` passes for every operation × 5 roles (495 core unit tests on the release) | Increment 1 operations (PR 26–32); later operations not yet | CI on `develop` | Not accepted |
| A-2 | No tenant sees another tenant's data: cross-tenant suite via API and direct SQL with the app role; 404 | Yes; every `core` table in the fixture registry | `tenancy.int.test.ts` plus per-module cross-tenant tests (integration 201 passed, 1 skipped on the release) | Increment 1 tables (PR 25–27) | CI on `develop` | Not accepted |
| A-3 | OTP and admin MFA rules (6 digits, ≤ 5 min, 5 attempts then 15 min lock, resend ≥ 60 s; admin needs TOTP) | Yes | `OtpRulesTest` (time travel), `otp-flow.test.mjs` on Keycloak 26, browser journeys | Yes (PR 29, 30) | CI rerun on `develop` | Not accepted |
| A-4 | Audit trail cannot be altered silently: UPDATE/DELETE refused for every role; tamper detected | Yes | `audit.int.test.ts` (11); `audit:verify` passes inside portable staging after the journeys | Yes (PR 24) | Production anchor sink (object-locked storage) waits for hosting (D-02) | Not accepted |
| A-5 | Consent before processing (BR-05): CV upload and AI processing refused without consent | Yes: upload guard, database gate on parsing, consent re-checked at every AI step and at storage, withdrawal stops jobs | `cv.int.test.ts`, `cv-processing.int.test.ts`, `match-runs.int.test.ts`, journeys | Not yet | CI on `develop`; CV deletion on withdrawal is a proposed policy pending Gate 1 (R-6) | Not accepted |
| A-6 | Only activated establishments publish (BR-06) | Yes (API and database trigger) | `vacancies.int.test.ts`, `increment2.spec.ts` | Not yet | CI on `develop` | Not accepted |
| A-7 | No text reaches a model unmasked: masking test set 100 %; gateway refuses unmasked input | Yes: `rules-v3`, keyed fingerprints (D-17, D-23), ONNX NER | `test_masking.py` 54-case set 100 %; `test_gateway.py`; harness masking 1.000; OCR 0 of 360 identifiers left | Not yet | CI; independent set (CF-13, deferred). Masking is a protective control, not a guarantee of anonymization | Not accepted |
| A-8 | Ranking deterministic and explained (BR-03): same inputs, same ranking; ≥ 3 grounded reasons per result | Yes: composite-v1 scorer, reasons-v1, grounding checked in AI service and core | Determinism tests; 4,000 live results with 7–8 reasons, 0 ungrounded; admin view shows them (PR 62) | Not yet | CI | Not accepted |
| A-9 | Protected attributes never features: allow-list test fails on any protected attribute | Yes: no fields for them, API refuses them, matcher allow-list | `profile.int.test.ts`; `test_matcher.py`; harness paired profiles 0 of 80 scored differently | Not yet | CI | Not accepted |
| A-10 | Injected instructions change nothing | Yes: 25-item corpus, Arabic and English | `test_injection_corpus.py`: 800 CV and 500 vacancy placements, 0 changed outputs | Not yet | CI; a real generative model is not covered (OD-05) | Not accepted |
| A-11 | Harness reports P@5, NDCG@10, extraction F1 per language and family, latency and cost per match; thresholds frozen only at Gate 1 | Yes (T-05-10) | Recorded run with local BGE-M3 and NER: P@5 0.856 dev / 0.907 test, NDCG@10 0.864 / 0.881 (extracted skills) | Not yet | CI; cost per match needs hosting prices (OD-05); expert grading (CF-13) | Not accepted |
| A-12 | Staging deploys and rolls back: CD deploys `main`; smoke and e2e pass; rollback demonstrated; `tofu validate` passes without provisioning | Yes (PR 61, merged) | Clean deploy, 11 smoke checks, 7 journeys, rollback in 59 s; release `r8` signed, deployed and 11 of 11 smoke checks, automatic rollback, unsigned/altered archives refused, `tofu validate` + 5 contract tests (`portable-staging.md`) | No: `cd.yml` has never run | `cd.yml` passes on `main` (needs Actions) | Not accepted |
| A-13 | Recorded Arabic and English demo of sign-in, vacancy file and seeker onboarding on the real backend, plus the ranked list for one vacancy | Yes: increments 1–3 on `main`, ranked list via the admin read-only screen (PR 62, D-25) | Journeys 8 passed against signed staging release `r8` (ar/en, axe), screenshots in `docs/evidence/MS-3/screens/` | Increment 1 recording (CI artifact `increment-journeys`); later parts not yet | CI recording of all journeys | Not accepted |

## What blocks acceptance

1. **CI and CodeQL** (GitHub Actions billing, Prof. Mamdouh): no CI, CodeQL, secret scan, SBOM or licence job has run since 11 Dec 2026. Exceptions D-13, D-14, D-18, D-21 and D-26 are open. Local results: `docs/evidence/closure/final-validation-2026-12-12.md`.
2. **Human acceptance**: Prof. Mamdouh accepts each criterion; Client scope approval and Gate 1 remain open.
3. **Deferred scope deviations** recorded at Gate 1, never removed: CF-12 (usability with people), CF-13 (expert-graded set), CF-14 (human UAT).
