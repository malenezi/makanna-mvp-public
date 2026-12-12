# Ranked list for one vacancy: admin read view and employer status (D-25)

Status: **built; verified locally on 12 Dec 2026; not CI-verified** (GitHub Actions refuses jobs for billing). Part of T-06-01 (In Progress), built early so criterion A-13 can show "the ranked list for one vacancy".

## Decision

D-25 (Prof. Mamdouh, 12 Dec 2026, 15:28 UTC): until review assignments exist (T-06-04, MS-4), platform administrators read the ranked list, audited and read-only. The employer sees the matching status only (BR-01).

## What was built

| Part | Where |
|---|---|
| Contract | `GET /api/v1/admin/match-runs`, `GET /api/v1/admin/match-runs/{id}` (`match.results.read`, platform administrators), `GET /api/v1/vacancies/{id}/matching` (`vacancy.read`) in `packages/contracts/openapi/core.yaml`; permission row in `permissions/matrix.json` |
| Core | `apps/core-api/src/modules/match-runs/application/ranked-list.service.ts`, `api/ranked-list.controller.ts`; `VacancyService.titles` for the vacancy title (no cross-module table read) |
| Web | Admin experience `/admin` (landing for administrators, 15-minute idle already applied to their sessions): list of scored runs, ranked-list page with the recommendation notice, provisional-settings notice, ranks, composite and component bars, grounded reasons, eligibility flags, versions; employer vacancy file shows the matching status |
| Copy | `app.admin.*`, `app.employer.file.matching.*` (Arabic schema, English), plural forms via ICU |

## Rules the tests prove

| Rule | Test |
|---|---|
| Only platform administrators read the list; employer, reviewer and seeker get 403; unknown run 404 | `match-runs.int.test.ts`; generated permission matrix (3 new operations × 5 roles) |
| Candidates appear only under the run's pseudonymous reference: no user id, email or name in the response | `match-runs.int.test.ts` |
| Every read is audited (`match_run.viewed`, actor role, run id, count) | `match-runs.int.test.ts`; journey checks the audit rows |
| System ranks and the deterministic order are kept; reasons ≥ 3 per result | `match-runs.int.test.ts` |
| A seeker who withdraws matching consent after scoring disappears from the list (BR-05) | `match-runs.int.test.ts` |
| The employer gets `{status, updatedAt}` only, `awaiting_review` after scoring; another establishment 404 | `match-runs.int.test.ts` |
| Arabic RTL and English LTR, axe WCAG 2.1 AA, notice shown, flags and below-threshold shown without exclusion | `apps/web/e2e-journeys/increment3.spec.ts` |

## Local results (12 Dec 2026)

- Core unit 495 passed (generated permission matrix included); match-runs integration 13 of 13.
- Browser journeys against portable staging built from this branch: 8 passed, 2 idle journeys skipped by design. Screens: `screens/ranked-list-ar.png`, `screens/ranked-list-en.png`.
- The journey writes one synthetic scored run to the database in the shape the matcher stores; its seekers are real matching-pool members, so the API's BR-05 check applies. Scoring itself is proven by the integration tests and the harness.

## Limits

- Reviewer access, decisions and overrides: T-06-04, T-06-05 (MS-4).
- The rate limit in the generated permission-matrix test is raised for that test only (more than 300 calls from one client a minute); the limiter keeps its own test.
