# MS-2 and MS-3 closure report

Status: **final for the 12 Dec 2026 release, local evidence only.** On 12 Dec 2026 at 15:50 UTC Prof. Mamdouh authorized the remaining merges, the promotion to private `main` and the public sync without waiting for CI (D-26), because GitHub Actions refuses every job for billing. This report closes the implementation work. It does **not** accept either milestone: Prof. Mamdouh accepts criteria and milestones, and CI and CodeQL verification is still owed.

## 1. Outcome

| Item | State |
|---|---|
| MS-2 (identity, tenancy, audit, journeys, AI pipeline v0, portable staging) | Implemented; A-1 to A-13 locally verified; A-3, A-4 and parts of A-1, A-2 and A-13 also CI-verified (PRs 23–32, before 11 Dec); not accepted |
| MS-3 (doc 21 criteria 1–7 and deliverables, including Arabic and English OCR) | Implemented; every criterion locally verified; not CI-verified; not accepted |
| Open pull requests for MS-2 and MS-3 | None (PRs 23–62 merged; PR 58 promoted the release) |
| CI and CodeQL | Not run since 11 Dec 2026, about 08:49 UTC (billing). Exceptions D-13, D-14, D-18, D-21, D-26 open |
| Commits | Private `develop` and `main`, and the public copy: `docs/governance/SYNC_LOG.md`, sync 4 |

## 2. Acceptance criteria

- A-1 to A-13: `docs/evidence/MS-2/acceptance-matrix.md`.
- Doc 21 MS-3 criteria and deliverables: `docs/evidence/MS-3/acceptance-matrix.md`.

Evidence levels used throughout:

1. **Implemented**: code and tests are on private `main`.
2. **Locally verified**: checks ran in the build environment.
3. **CI-verified**: GitHub Actions passed. Only PRs 23–32 have that level.
4. **Formally accepted**: Prof. Mamdouh accepted the criterion. None is accepted yet.

| ID | Implemented | Locally verified | CI-verified | Formally accepted |
|---|---|---|---|---|
| A-1 permission matrix | Yes | Yes | Increment 1 operations only | No |
| A-2 tenant isolation | Yes | Yes | Increment 1 tables only | No |
| A-3 OTP and admin MFA | Yes | Yes | Yes (PRs 29, 30) | No |
| A-4 audit tamper evidence | Yes | Yes | Yes (PR 24) | No |
| A-5 consent before processing | Yes | Yes | No | No |
| A-6 only activated establishments publish | Yes | Yes | No | No |
| A-7 masking before any model call | Yes | Yes | No | No |
| A-8 deterministic, explained ranking | Yes | Yes | No | No |
| A-9 no protected attributes as features | Yes | Yes | No | No |
| A-10 injection resilience | Yes | Yes | No | No |
| A-11 harness metrics | Yes | Yes (recorded run, real local models) | No | No |
| A-12 staging deploy and rollback | Yes | Yes (local host, signed releases) | No (`cd.yml` never ran) | No |
| A-13 ar/en demo including the ranked list | Yes | Yes (8 journeys on signed staging) | Increment 1 only | No |

## 3. Pull requests

| PRs | Content | Merge | Verification |
|---|---|---|---|
| 23–32 | Plan record, audit chain, permission guard and RLS, permission-matrix tests, invitations, outbox and idempotency, Keycloak OTP/TOTP, web sign-in, AppSec baseline, integration ports | 11 Dec | CI green at the time |
| 33–44 | Reference data, establishments, vacancy file, consents, seeker profile, CV quarantine, increment 2 screens, review fixes, AI job model, CV erasure (proposed policy), contract tests, gateway and masking v0 | 11 Dec, D-13 | Local |
| 45–46 | Privacy hardening, ingestion | 11 Dec, D-14 | Local |
| 47 | Sync policy (D-15) | 11 Dec, authorized | Local |
| 48 | CV processing with fingerprints (D-17) | 11 Dec, D-18 | Local |
| 49–57 | ClamAV, skill and vacancy extraction, NER, embeddings, matcher, explanations, harness and registry, privacy gaps, OCR, load limits | 12 Dec, D-21 | Local |
| 60 | One CI run per commit (D-24) | 12 Dec, D-26 | `actionlint`; behaviour observed on a PR opening |
| 59 | Status records for D-21–D-23, acceptance matrix | 12 Dec, D-26 | Local |
| 61 | Portable staging, signed CD, rollback, OpenTofu (T-11-06, T-11-07) | 12 Dec, D-26 | Local |
| 62 | Admin read-only ranked list, employer matching status (D-25) | 12 Dec, D-26 | Local |
| closure | This report, final validation, D-26 record | 12 Dec, D-26 | Local |
| 58 | `develop` → `main` promotion | 12 Dec, D-26 | Local |

## 4. Test results (local, release state)

Details and commands: `final-validation-2026-12-12.md`.

| Suite | Local result | CI |
|---|---|---|
| Lint, types, build, module boundaries | pass | Not run |
| Unit tests (core, UI, i18n, web) | 605 passed (core 495) | Not run |
| Core integration (PostgreSQL 16, app role) | 201 passed, 1 skipped | Not run |
| AI service (real clamd, Tesseract, pinned NER and BGE-M3) | 499 passed | Not run |
| Storybook visual and axe (ar/en) | 80 passed | Not run |
| Web prototype journeys | 4 passed | Not run |
| Signed staging release `r8` | verified, deployed, 11 of 11 smoke checks | Not run (`cd.yml`) |
| Sign-in and increment journeys on `r8` (ar/en, axe) | 8 passed, 2 skipped (idle-timeout journeys run separately) | Not run |
| Rollback | one-step rollback in 59 s, automatic rollback on a failing release, altered and unsigned archives refused (`MS-2/portable-staging.md`) | Not run |
| OpenTofu | 4 configurations valid, 5 of 5 contract tests | Not run (`iac` job) |
| AI harness (real local models) | P@5 0.856 dev / 0.907 test, NDCG@10 0.864 / 0.881, masking 1.000, grounding 1.00 | Not a CI job |
| OCR evaluation | 90 of 90 read, recall 0.974, 0 of 360 identifiers left | Not a CI job |

## 5. Security evidence

| Check | Local | CI |
|---|---|---|
| Secret scan (gitleaks history, `check-secrets`) | Clean | Not run |
| Licences (JS and Python) | Pass; 10 exceptions approved (D-22) | Not run |
| Dependency audit | Production clean; 23 development-only advisories open (Vitest 2, Redocly → Faker) | Not run |
| SBOM (CycloneDX 1.6) | `sbom-js-production-final-2026-12-12.cdx.json` (197), `sbom-ai-service-final-2026-12-12.cdx.json` (32) | Not run |
| CodeQL | Cannot run locally | Not run |
| Image signing | Altered and unsigned archives refused | Not run |
| Public copy confidentiality | Sanitizer and scans before sync 4 (`SYNC_LOG.md`) | — |

## 6. Decisions recorded during MS-2 and MS-3

D-12 (authorization), D-13, D-14, D-18, D-21, D-26 (verification exceptions), D-15 (sync policy), D-16 (OCR in MS-3), D-17 and D-23 (identifier fingerprints), D-19 (model and signature hosts), D-20 (flag-only eligibility), D-22 (licence exceptions), D-24 (CI triggers), D-25 (ranked-list access). Register: `docs/governance/DECISION_LOG.md`.

## 7. Outstanding risks, limitations and deferred items

- **CI and CodeQL** have not run on PRs 33–62, now on `main` and in the public copy. A defect they would catch may already be published; fixes then follow the normal path.
- **Development-tool advisories**: 23 in test and documentation tools (none shipped); upgrade Vitest and Redocly.
- **Masking** is a protective control, not a guarantee of anonymization; the independent test set is deferred (CF-13).
- **Provisional configuration**: weights 0.35/0.15/0.25/0.15/0.10, thresholds, consent texts, size bands; nothing auto-rejects (BR-02), eligibility is flag-only (D-20).
- **Proposed policy**: CV deletion on `cv_processing` withdrawal pending Gate 1.
- **Hosting-dependent**: KMS (T-11-03), S3 adapter (R-5), production audit anchor, official ClamAV signatures on a staging host, cost per match (OD-05).
- **Review workflow**: the ranked list is admin-only and read-only until review assignments (T-06-04, MS-4); employers see matching status only (D-25).
- **Deferred scope deviations**: CF-12, CF-13, CF-14; OD-25 to OD-28 stay unimplemented.
- **Keyless image signing** writes the repository name and commits to the public Sigstore log when `cd.yml` first runs, unless a signing key secret is configured.

## 8. Final commits

The exact private `develop` and `main` commits and the public commits are recorded in `docs/governance/SYNC_LOG.md`, sync 4, written right after publication.
