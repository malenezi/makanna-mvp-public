# CV processing between core and the AI service (T-06-02 slice A, 11 Dec 2026)

**Status: In Progress.** Slice A connects an uploaded CV to the AI service's scan, extraction and masking, and stores the result. Skills with evidence spans (the task's acceptance criterion) need extraction (T-05-05), and the 60-second SLA metric comes with observability. Verification is local only: GitHub Actions refuses all jobs for account billing, so required CI has not run on this change.

## Flow

1. **Upload verified** (`cv.uploaded`, existing). The worker (`pnpm worker`, `src/worker.ts`) relays the outbox to in-process handlers.
2. **Job created** (`CvProcessingService.requestProcessing`). This happens only while the document waits for its scan, no job is open, and `cv_processing` consent stands. Otherwise `cv.processing_skipped` is audited. The job carries ids only (`{documentId}`).
3. **Dispatched** (`AiDispatcher`). The job is signed and sent to `POST /v1/jobs/process_cv`. A cancelled or finished job is never sent. A failed send is retried by the outbox with backoff.
4. **Input released** (`GET /api/v1/internal/ai-jobs/{jobId}/cv-input`, service signature only). The call returns the file and keyed fingerprints of the person's name and email. It is refused (409 `PROCESSING_NOT_ALLOWED`) unless:
   - the job is the document's current job;
   - the document still waits;
   - consent still stands.
   If the identifiers cannot be read, the call answers 503 and the job is retried. The file is never released without them.
5. **AI service** (`makanna_ai/jobs/process_cv.py`). The steps run in this order:
   - mandatory scan first; the development EICAR-only stand-in is refused unless explicitly allowed;
   - extraction in the limited worker process;
   - masking with the fingerprints.
   The normalized text, its offset map and the masked text go back on `PUT .../cv-artifacts` (signed, same checks) into `derived/cv/<id>/`. The job result holds only:
   - the verdict;
   - quality facts;
   - provenance (scanner, scanTrust, versions, file hash);
   - entity counts.
   No model is called.
6. **Result applied** (`ai_job.completed`, `applyResult`). The document moves to one of these states:
   - `infected`: the file and anything derived are deleted;
   - `parsed`: through `clean` and `parsing`, only if the text and masked text were stored;
   - `unreadable`: with a reason such as `scanned_unsupported` or a refusal code.
   Otherwise it stays `scan_pending` with an error code:
   - retryable codes are tried again after `CV_PROCESSING_RETRY_AFTER_SECONDS`, up to `CV_PROCESSING_MAX_ATTEMPTS` (provisional configuration, defaults 300 s and 3);
   - other codes stop.
   In production a clean verdict from anything but a production-grade scanner stops with `SCAN_NOT_TRUSTED`. Without standing consent nothing moves past the scan and the derived text is removed.

## Controls

| Control | Where | Verified by |
|---|---|---|
| Consent checked at job creation, input release, artifact storage and result (BR-05); the database trigger also refuses `parsing`/`parsed` without consent | `cv-processing.service.ts`, migration 0012 | `test/integration/cv-processing.int.test.ts` (withdrawal case) |
| Person isolation: jobs act as `system` with the owner's id; another person cannot start processing someone else's document | same | integration test |
| Identifiers never sent to the AI service (D-17, doc 04 §8): fresh random key per release, HMAC-SHA256 of the normalized value, word count; the AI service masks matching word windows | `domain/cv-processing.ts` `fingerprint`, `makanna_ai/masking/fingerprints.py` | shared vector in both suites; integration test checks the response holds no name or email and a new key each time; `tests/test_process_cv.py` |
| Masking before anything leaves the AI service towards a model; the masked text is what later stages read | `process_cv.py`, `masked_for_model` | `tests/test_process_cv.py` (`verify` on the masked text finds nothing) |
| Mandatory scan, fail closed | `ingest`, `applyResult` | AI tests (scanner unreachable, stand-in not allowed); core unit test (`SCAN_NOT_TRUSTED`) |
| Result data filtered to known keys with short primitive values; artifacts validated (length, offsets, version, counts) | `domain/cv-processing.ts` | `test/cv-processing-domain.test.ts` |
| Audit without content: `cv.processing_requested`, `cv.processing_input_released` (count of fingerprints), `cv.artifacts_stored` (length, counts), `cv.scanned`, `cv.parsed`, `cv.infected`, `cv.unreadable`, `cv.processing_failed` | service | integration test asserts payloads and the absence of name, email and CV text |
| Replacing or deleting a CV now also deletes its derived text (it previously deleted only the file) | `cv.service.ts` | integration test |
| Result `versions` keys as the AI service sends them (`scanTrust`, `modelCalls`, `model.<purpose>`) were refused by core's validation; accepted now, at most 40 keys | `matching/domain/ai-job.ts` | `test/service-signature.test.ts` |

## Final review before merge (11 Dec 2026)

The review covered the points Prof. Mamdouh named (17:36 UTC). Each finding was fixed and tested before the merge.

| Point | Result | Evidence |
|---|---|---|
| Consent at every stage, including withdrawal during a queued or active job | Checked at job creation, input release, artifact storage and result, and by the database trigger. A withdrawal moves the document to `erasure_pending` and cancels open jobs, with these effects: a queued job is never sent; a job already running gets 409 on artifacts and on its result; text stored before the withdrawal is erased at once | `cv-processing.int.test.ts`: three withdrawal cases (queued, working, after storage) |
| Fingerprints cannot be recovered or exposed through logs, APIs or error messages | **Finding fixed.** Core's request log wrote the `X-Makanna-Signature` header, which can be replayed for five minutes (this affected the T-05-01 callback too). It is now redacted, along with any `fingerprints` or `content` field. Fingerprints exist only in the signed `cv-input` response, under a fresh key each time. The AI service keeps them in memory for the one job. Refusals carry problem details only. The audit records only a count | `test/pii-scrubber.test.ts` (pino redaction), integration test on refusal bodies; residual risk below |
| Audit traceable without names, emails or CV content | Each step records the document, the job id, system actor, codes, counts and versions. The AI job's own entry carries scanner and masking versions | integration tests assert payloads and the absence of name, email and CV text |
| Replacing a CV removes the previous extracted text and invalidates its processing | **Finding fixed (race).** Replacement now locks the previous documents before deleting their objects, so artifacts cannot be written after the deletion. It deletes the derived text and emits `cv.replaced`. The worker then cancels open jobs, and deletion does the same through `cv.deleted` (`cv.processing_cancelled` is audited). The old job's input, artifacts and result are refused | replacement and deletion cases |
| Consistent handling of outcomes | Infected: file and derived data deleted. Parsed: file and text kept. Unreadable or unsupported: derived data deleted, file kept as the seeker's current CV with a reason. **Finding fixed:** a stopped or exhausted attempt used to leave the document showing an endless scan; it now shows `statusReason: processing_stopped` (the seeker screen is T-07-03, MS-4) | outcome cases, attempt-limit case |

**Residual risk.** Whoever holds the service secret can read the signed response, and with the key could test guesses of a name against the fingerprints. That party can also read the CV itself, so fingerprints add no exposure beyond the file. They do keep the name and email values out of the AI service, its job store and its logs.

## Local verification (11 Dec 2026, not CI)

- Core unit tests: 421 passed (after the review fixes).
- Core integration (PostgreSQL 16, fresh database): 154 passed, 1 skipped. Includes `cv-processing.int.test.ts` (20).
- Migration 0015 up, down and up again.
- AI service: 215 passed; ruff, format and mypy clean.
- `lint:root`, `secrets:check` and `deps:check` passed; contract lint valid (6 existing warnings).
- **Real cross-service run.** Core API, worker and AI service ran as separate processes with the development scanner stand-in, on synthetic fixtures:
  - an Arabic text CV became `parsed` (224 characters; name, phone and email masked);
  - a CV with the EICAR test string became `infected` and its file was deleted;
  - a scanned PDF became `unreadable` (`scanned_unsupported`);
  - a first attempt that core refused (identifiers unreadable after a key change) was retried automatically and then succeeded.
  No name, email or phone appeared in any log or audit entry. The audit chain verified (1,821 entries).

## Open

- Skills with spans (T-05-05) and the SLA metric. T-06-02 stays In Progress.
- Real ClamAV engine (next PR). The stand-in stays unacceptable outside local tests.
- Limits under realistic load. `TIMEOUT` and `RESOURCE_LIMIT` are currently final refusals, which may need to become retryable under load.
- OCR, late in MS-3 (D-16).
- The extraction offsets point into the extracted text before normalization, which is not stored. It can be re-derived from the stored file.
- The phone number is not fingerprinted (it stays in the identity provider). The general phone rules still mask phone numbers.
