# Increment 2 technical review: PRs 33–39

_11 Dec 2026 · Reviewer: Claude (implementation author), at Prof. Mamdouh's request · Scope: the stacked PRs 33–39 on `malenezi/makanna-mvp` and their integration with increment 1. This is a self-review: it records what was checked and found; it is not an independent acceptance._

**Outcome.** No blocking defect found. Two findings fixed in PR 40 (stacked on PR 39, so the reviewed branches and commits are unchanged). Four observations recorded for increment 3 or for a decision. Increment 2 is **not complete**: nothing is merged, CI has not run (GitHub Actions billing), and local results are interim evidence only.

## 1. Dependencies and merge order

The PRs form one stack; each branch contains the one before it. Merge strictly in this order, each by fast-forward onto `develop` once its own required checks are green on its latest head:

| Order | PR | Branch | Depends on |
|---|---|---|---|
| 1 | 33 | `feature/T-04-03-reference-data` | `develop` (increment 1, cc33a6e) |
| 2 | 34 | `feature/T-04-05-establishments` | 33 |
| 3 | 35 | `feature/T-04-10-vacancy-file` | 34 (activation status gates publishing), 33 (occupations, skills) |
| 4 | 36 | `feature/T-04-06-consents` | 35 |
| 5 | 37 | `feature/T-04-07-seeker-profile` | 36 (consent module), 33 (skills) |
| 6 | 38 | `feature/T-04-08-cv-quarantine` | 37 (candidate profile), 36 (consent guard) |
| 7 | 39 | `feature/T-07-increment2-screens` | 38 and all above |
| 8 | 40 | `feature/T-04-increment2-review-fixes` | 39 |

## 2. Files and capabilities changed

| PR | Capability | Main files | Migration |
|---|---|---|---|
| 33 | Versioned reference data (job families, occupations, skills, economic activities, localization guidance), audited importer, search API | `modules/reference-data/`, `data/reference/dev-sample-v0` | 0006 |
| 34 | Establishment registration, submission, activation, rejection, suspension and reinstatement with reasons; duplicate-CR flag | `modules/establishments/` | 0007 |
| 35 | Vacancy file: details, classification, skills with importance, confirmation, lifecycle (publish, pause, resume, close with reason), history, readiness | `modules/vacancies/` | 0008 |
| 36 | Consent purposes with versioned bilingual texts, grant, decline, withdrawal (24 h effective-by), history, guard for other modules | `modules/privacy/` | 0009 |
| 37 | Seeker profile, experiences, qualifications, skills with provenance, confirmation; encrypted identifiers | `modules/candidates/`, `common/crypto/field-cipher.ts` | 0010 |
| 38 | CV upload to quarantine through a signed URL, verification of size and type, replacement, deletion; storage port | `modules/candidates/`, `modules/integration-ports/` | 0011 |
| 39 | Employer and seeker screens (server components and server actions), ar/en catalogues, browser journeys, report | `apps/web/src/app/[locale]/(employer\|seeker)/`, `apps/web/src/product/`, `e2e-journeys/` | — |
| 40 | Review fixes: database consent gate before CV processing; plural-safe count in one hint | `0012_cv_consent_gate.sql`, `cv.int.test.ts`, i18n | 0012 |

Contracts: every new operation is in `packages/contracts/openapi/core.yaml` with `x-permission` and a row in `permissions/matrix.json`. No employer role has any operation on candidate data.

## 3. Test evidence and remaining gaps

Local, on the head of PR 40 (fresh PostgreSQL 16 database, application connecting as a non-owner role so grants and row-level security apply):

- Core unit tests 402 passed; integration tests 117 passed, 1 skipped (12 files).
- Web unit 17, i18n 24; browser journeys (real Keycloak, core API, web; ar and en with axe) 7 passed on PR 39.
- Typecheck, lint, RTL lint, synthetic-data scan, link check, dependency rules, secret scan, actionlint (0 findings).

Gaps:

1. **Required CI has not run** on any PR head (§7). Local results do not replace it.
2. Consent withdrawal can only be shown to stop *upload, completion and parsing*. Stopping *matching* (C7.2, WF-5) cannot be demonstrated until the matching pool exists (increment 3); the test is planned there.
3. Increment 2 browser evidence (A-13) exists locally only.
4. No independent human review yet; CF-12/13/14 remain deferred and visible.

## 4. Security and privacy findings

Checked: backend authorization (permission matrix per operation and role, enforced in the API, not the screens; the web app calls the API with the user's token from the server), tenant isolation (row-level security on every tenant table with cross-tenant 404 tests), person isolation (person policy on every candidate table), encryption, CV handling, consent, audit.

| # | Finding | Severity | Resolution |
|---|---|---|---|
| R-1 | The CV state machine allowed `clean → parsing` without re-checking consent at the database; only the API checked consent, and only at upload and completion. A future job could have parsed a CV after withdrawal. | High (BR-05) | **Fixed in PR 40:** trigger refuses `parsing`/`parsed` without a standing `cv_processing` consent; a context that cannot see the consent counts as refusal. Test: withdraw → refused; grant → allowed. |
| R-2 | The description hint printed a configurable count with a fixed noun form (correct for 80, wrong for 100). | Low (UI language) | **Fixed in PR 40:** ICU plural with the six Arabic categories. |
| R-3 | The person policy accepts writes only when `app.user_id` equals the row owner, so background jobs must act on the owner's behalf (`system` + owner id). | Observation | Documented in the candidates README; increment 3 workers follow it. |
| R-4 | `platform_admin` and `system` can read person-scoped rows at the database level. Doc 19 allows an audited administrator view of identity; no administrator endpoint reads person data today. | Observation | Keep; any future administrator read must be an audited endpoint (MS-6). |
| R-5 | Completion reads the whole object (≤ 5 MB) to check 8 magic bytes. | Low | Ranged read in the S3-compatible adapter (increment 3). |
| R-6 | After withdrawal of `cv_processing`, an already uploaded CV stays stored (not parsed). Whether withdrawal should also delete it is not stated in the sources (deletion is a data-subject request today). | Decision | Direction given 11 Dec 2026; implemented as a proposed policy pending Gate 1 in the PR after 41 (`docs/evidence/MS-3/cv-erasure-on-withdrawal.md`). |

Confirmed as designed: identifiers sealed with AES-256-GCM bound to table, column and owner (verified in the database by test); production refuses the local key until KMS (T-11-03, blocked on hosting). The file name is never stored. The object key carries no personal data. There is no endpoint that returns CV content. The upload URL is signed (type, size, expiry, timing-safe check) and the development storage driver is refused in production. Consent records are append-only. Audit entries are written in the same transaction for every establishment, vacancy, consent, profile and CV change, and asserted in tests.

## 5. Acceptance criteria supported by each PR

| Criterion | PRs | State |
|---|---|---|
| A-1 permission matrix | 33–38 | Met for current operations |
| A-2 cross-tenant isolation | 34, 35 (tenant), 36–38 (person) | Met for current tables |
| A-5 consent before processing | 36, 38, 40 | Partially met (AI component in increment 3) |
| A-6 only activated establishments publish | 34, 35, 39 | Met, subject to this review's evidence and green CI |
| A-9 no protected attributes as features | 37 | Partially met |
| A-13 recorded ar/en demo | 39 | Evidence recorded locally, pending verification and repository integration |

## 6. Architecture and scope concerns

- **Early MS-4 screens** (report §7): built as a journey dependency, still owned by MS-4; statuses unchanged.
- **Provisional configuration and consent texts** stay marked provisional (size bands, contract types, qualification and language levels, description minimum 80, level bands, HR scope `assigned`; consent texts until the DPIA and legal opinion).
- **OD-27 and OD-28** are not implemented. The withdrawal screen says the effect on open nominations is undecided.
- **Stack depth:** eight stacked PRs make a fix in an early PR ripple upwards; future increments use shorter stacks.
- No cloud dependency was introduced; storage stays behind the port.

## 7. CI status

All required jobs are refused before any step runs. The annotation on every job reads: "(GitHub Actions billing refusal; exact message withheld in the public copy)" Counted on the latest heads of PRs 33–39: 126 job runs, all with that one annotation.

Blocked jobs (workflow `CI`): Node (lint, typecheck, test, build); Storybook, axe and visual regression; Web prototype journeys, axe; Python AI service; Integration (PostgreSQL 16 + pgvector); Sign-in and increment journeys (Keycloak, core API, web); Secrets, SBOM, licences. Workflow `CodeQL`: analyze (javascript-typescript), analyze (python). Also affected when triggered: `Model benchmark` (manual or benchmark paths) and `CD` (pushes to `main`).

Other configuration: actionlint reports no errors. One cost issue: `CI` and `CodeQL` run on both `push` and `pull_request`, so each push to a PR branch runs every job twice (18 job runs instead of 9). Narrowing the triggers would halve Actions minutes; it is not changed without approval.

Account action to restore Actions (account owner only): open GitHub **Settings → Billing and licensing** for the personal account and (a) under **Payment information**, update the payment method and settle any failed payment, and (b) under **Budgets and alerts**, check that no Actions budget is set to stop usage at its limit, or raise it. Then re-run the jobs on the latest PR heads.
