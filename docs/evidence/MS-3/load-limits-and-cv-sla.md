# Ingestion limits under load and CV processing SLA metric (12 Dec 2026)

Evidence level: **local runs in the build environment** (4 CPUs, 16 GB). Not CI (GitHub Actions refused for billing, D-13/D-14/D-18), not staging. Synthetic files only.

## 1. Ingestion limits under concurrent load (T-05-04, MS-3 "limits under realistic load")

**What changed (PR 57).** The limited extraction worker (fresh `python -I` process with wall-clock timeout, address-space, CPU-time, no core dumps, no file writes) now also has a per-instance parallelism cap: at most `MAKANNA_AI_INGEST_MAX_PARALLEL` (default 4, ceiling 32) workers run at once, so worker memory is bounded by `max_parallel × memory_mb`. A file that waits longer than `MAKANNA_AI_INGEST_QUEUE_WAIT_S` (default 60 s, ceiling 600 s) for a slot is refused with `INGEST_BUSY`; core treats that code as retryable (`RETRYABLE_CODES`) and tries again later with its normal attempt limit. Like the other limits, configuration can tighten these values but cannot remove them.

**Load run.** `infra/load/ingest-concurrency.py` (from `apps/ai-service`: `uv run python ../../infra/load/ingest-concurrency.py OUT.json`). 200 files submitted at once from 32 job threads through the production path (scan, then the limited worker): Arabic, English and mixed PDFs, DOCX including a 4,000-line CV, and one hostile file in five (zip bomb, entity expansion, macros, corrupted PDF, oversized). Result file: `load/ingest-concurrency-2026-12-12.json`.

| Measure | Result |
|---|---|
| Files, job threads, worker slots | 200, 32, 4 |
| Wall time for the burst | 14.1 s (about 850 files per minute) |
| Time per file, upload to result, including waiting for a slot | p50 0.29 s, p95 13.4 s, max 14.0 s |
| Worker processes running at once | peak 4 (gauge) and 4 (observed in `/proc`) |
| Worker memory, all live workers together | peak 164 MB; bound 4 × 1024 MB |
| Outcomes | 160 extracted; 8 each of `ARCHIVE_LIMITS`, `ACTIVE_CONTENT`, `MACROS`, `CORRUPTED`, `TOO_LARGE`; 0 unexpected |
| Memory limit tripped under load (16 MB, 60 files, 32 threads) | 60 × `RESOURCE_LIMIT`, 0 extracted, 0 workers left behind |
| Time limit tripped under load (0.05 s, 60 files, 32 threads) | 60 × `TIMEOUT`, 0 extracted, 0 workers left behind |

Three repeat runs gave the same outcomes (wall 14.1–15.3 s). An earlier sampler counted one exiting process as a fifth worker; the sampler now counts only running or sleeping processes, and the in-process gauge never exceeded 4.

**Not shown by this run.** The CPU-time limit is set on every worker but was not tripped (each file needs well under 1 s of CPU); it is covered only by its configuration test. The scan used the development stand-in, so ClamAV throughput under load is not measured here (real ClamAV evidence: `clamav-official-signatures-2026-12-12.md`). Staging-scale load (T-11-05, k6) is MS-9 scope.

## 2. CV processing SLA metric (T-06-02, C2.4)

C2.4 asks for skills shown within 60 s for 95 % of uploads; T-06-02 asks that the SLA metric be emitted (the p95 target itself is verified by T-11-05 on staging).

**What changed (PR 57).** Migration `0021_cv_processing_sla` adds `uploaded_at` (set when the file is in storage and the document moves to `scan_pending`: the clock starts there) and `processing_ms` to `core.cv_documents`. At each final outcome (`parsed`, `unreadable`, `infected`, or processing stopped) core stores the duration and logs one structured line `{"metric":"cv_processing_sla","outcome":…,"elapsedMs":…,"withinSla":…}`. The target is configuration (`CV_PROCESSING_SLA_SECONDS`, default 60). A stopped document never counts as within target. The line carries no document id, text or identifier. `slaSummary` computes the share within target and the nearest-rank p95 for reports.

**Tests.** `test/cv-sla-domain.test.ts` (metric, boundaries, stopped outcome, p95); `cv-processing.int.test.ts` asserts `uploaded_at` is set and `processing_ms` is stored on the parsed path.

**Indicative timing.** In the burst above the slowest file finished 14 s after submission, which leaves room under 60 s at this volume on one instance. That is an indication from a local run, not the C2.4 measurement.

## 3. Checks run (local)

- AI service: `uv run pytest` (full suite), ruff, mypy: pass.
- Core: unit tests, typecheck, lint: pass. Integration (fresh database): 198 passed, 1 skipped. One earlier full run had one failure in `profile.int.test.ts` that did not reproduce alone or in a second full run; it is recorded here as an intermittent test, not related to this change.
