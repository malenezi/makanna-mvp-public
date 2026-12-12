# CV erasure after withdrawal of the `cv_processing` consent

**Status: proposed product policy, pending formal legal validation at Gate 1.** Direction given by Prof. Mamdouh on 11 Dec 2026 to resolve review finding R-6. It is not an approved Client or legal requirement and must not be presented as one. Policy tag in code and audit: `proposed-cv-erasure-on-withdrawal-v1`.

## Policy

When a seeker withdraws consent for CV processing, the stored CV and every artifact derived from it are deleted, unless a documented legal or regulatory retention obligation requires otherwise. Data held under another valid purpose (the profile, self-added skills, the `matching` consent) is not touched.

## Workflow

| Step | When | Implementation |
|---|---|---|
| 1. Restrict | In the withdrawal transaction | Trigger `cv_erasure_on_withdrawal` (migration `0014`) on the `consent.withdrawn` record: every CV of the person in a live state moves to `erasure_pending`. The 0012 trigger already refuses parsing without consent; the seeker can no longer complete, replace or delete a pending document (403/409) |
| 2. Leave the matching pool | Same transaction | CV-extracted skills are deleted; skills the seeker edited keep the skill but lose the CV span and confidence; self-added skills stay. The person remains matchable only through data under the `matching` consent |
| 3. Invalidate caches | Same transaction | Stored Idempotency-Key responses for `/api/v1/me/cv*` are deleted (the only response cache in the system today) |
| 4. Stop queued work | Right after commit, then on every retry | `AiJobsService.cancelForSubject` cancels queued and dispatched AI jobs (`CONSENT_WITHDRAWN`); a late result for them is refused (409) and nothing is stored |
| 5. Delete | Right after commit | `CvErasureService` deletes the original object and the derived keys `derived/cv/<id>/{text,text-offsets,masked,masking-report}` (the convention every processing stage must write under) |
| 6. Close | When the signed upload URL has expired | A URL issued before the withdrawal can still deliver a file for up to 15 minutes, so the record stays `erasure_pending` (`UPLOAD_WINDOW_OPEN`) and the deletion runs again after expiry before the record becomes `erased` |
| Retry | Scheduled sweep (`pnpm cv-erasure:sweep`) and every later withdrawal | A storage failure keeps the record `erasure_pending`, counts `erasure_attempts`, stores the code `STORAGE_UNAVAILABLE` and audits `cv.erasure_retry_scheduled` |
| Legal hold | Before deleting | A documented `retention_hold_reason` moves the record to `retained`: nothing is deleted, the seeker cannot act on it, processing stays refused, audit `cv.erasure_withheld` with the reason code |

What remains after erasure: the record id, owner, content type, declared size, timestamps, status, attempt count and the audit trail. No file name, text, span or stored size. Audit payloads carry counts, codes and the policy tag only, never CV content.

Idempotency: every step is guarded by the current status, so repeating the withdrawal (409 "Nothing to withdraw"), rerunning the erasure or the sweep, or granting and withdrawing again leaves finished records unchanged and audits `cv.erased` once per document.

Not covered here: vector purge and match results arrive with the matching pool (PR 45 in the design); they read the same `consent.withdrawn` event. OD-27 (open nominations) stays undecided.

## Evidence

`apps/core-api/test/integration/cv-erasure.int.test.ts` (10 tests): setup with a completed CV, an open upload, derived files, three skill sources, a cached response and a queued job; withdrawal deletes file, derived files, derived skills and cache and cancels the job; a late AI result gets 409; the `matching` consent and the profile stay; open upload URLs stay restricted and a late copy is deleted on expiry; a storage failure is retried by the sweep; a legal hold keeps the file and blocks the seeker; repeated runs and withdrawals change nothing; audit has no CV content; no session can move an erased record. Unit: `test/cv-domain.test.ts` (erasure transitions). Migration 0014 applied, reverted and re-applied cleanly.

## Open for Gate 1

- Legal validation of the policy itself and of the retention-hold reasons (who may set a hold, which codes, review period).
- Whether the 15-minute upload window should be shortened or revoked actively by the S3 adapter.
- Production schedule for the sweep (with portable staging, PR 47).
