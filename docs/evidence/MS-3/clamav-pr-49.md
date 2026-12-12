# Real ClamAV scanning (MS-3 PR 49, T-05-04, 11 Dec 2026)

**Status: built and tested locally against the real ClamAV engine with test signatures. It is not yet a production malware scan.** Official signatures cannot be downloaded here, and required CI has not run (Actions refuses jobs for billing).

## What changed

- **Trust assessed before every scan** (`makanna_ai/ingestion/scan.py`). The scanner reports one of three levels:
  - `production`: ClamAV with official signatures no older than `MAKANNA_AI_CLAMD_MAX_SIGNATURE_AGE_HOURS` (provisional default 48);
  - `test-signatures`: the real engine with only the locally built test database;
  - `development-only`: the EICAR-only stand-in, which is not an antivirus.

  Ingestion refuses anything but `production` unless explicitly allowed. That is possible only in `development` or `test`, through `MAKANNA_AI_ALLOW_TEST_SIGNATURES` or the stand-in setting; both are refused in other environments at start-up. Core in production refuses every non-`production` scan (`SCAN_NOT_TRUSTED`).
- **Every case without a trustworthy verdict refuses the file** (`SCAN_UNAVAILABLE`, retried by core within the attempt limit):

  | Case | Code |
  |---|---|
  | Scanner unreachable | `ConnectionRefusedError` and similar |
  | No answer in time | `TIMEOUT` |
  | Engine error, such as the size limit | `INDETERMINATE` |
  | Partial reply | `INCOMPLETE_REPLY` |
  | Unexpected reply | `UNTRUSTED_REPLY` |
  | Stale signatures | `SIGNATURES_STALE` |

  With stale signatures the file is never sent to the scanner.
- **Provenance and audit.** The result and core's job audit entry record:
  - the scanner and its trust;
  - the engine (`ClamAV 1.5.5`);
  - the official signature version and date, when they are loaded.
- **Readiness.** `GET /health/ready` answers 503 while the scanner is unreachable, stale, or not trusted for the environment.
- **Test engine tooling.** `infra/clamav/` provides:
  - a signature database generator (EICAR and a synthetic marker, assembled at run time);
  - a clamd test configuration;
  - instructions.

  CI's Python job now installs `clamav-daemon` and runs the real-engine tests.

## Verification (local, not CI)

| Check | Result |
|---|---|
| Protocol tests (`tests/test_clamav.py`, scripted clamd) | fresh, stale and missing official signatures; unreadable version; clean and infected; size-limit and engine errors (indeterminate); partial and garbled replies; silent scanner (timeout under 2.5 s with a 0.5 s limit); unreachable scanner; settings refusals; readiness 200/503 |
| Real-engine tests (ClamAV 1.5.5, test signatures, `MAKANNA_TEST_CLAMD_PORT=3310`) | four synthetic PDFs and a DOCX clean; EICAR as a file, appended to a PDF and inside a DOCX, plus the synthetic marker inside a DOCX, all found; a 7 MB stream is indeterminate; without the development allowance, ingestion refuses the test-signature engine |
| AI service suite | 238 passed with the real engine (231 passed and 7 skipped without it); ruff, format and mypy clean |
| Core | domain test: a `test-signatures` or `development-only` clean verdict stops with `SCAN_NOT_TRUSTED` in production; a fresh official verdict parses with engine and signature versions |
| Cross-service run (core API, worker, AI service, real clamd) | Arabic text PDF and mixed Arabic-English PDF `parsed`; EICAR in a PDF and EICAR in a DOCX `infected` and deleted; scanned PDF `unreadable` (`scanned_unsupported`). Outage drill: clamd stopped, readiness 503, a new CV failed with `SCAN_UNAVAILABLE` and stayed waiting; clamd restarted, readiness 200, the CV was retried automatically and parsed. No identifier or EICAR string in any log or audit entry; service signatures appear as `[redacted]` in core's log; audit chain verified (1,856 entries) |

## Open

- **Official signatures.** Production (staging, T-11-06) needs `freshclam` from `database.clamav.net` or an approved mirror. That needs a hosting egress or mirror decision once hosting is contracted; this environment's network did not allow it until 12 Dec 2026. Update 12 Dec 2026: with `database.clamav.net` allowed, a local run with official signatures passed 14 of 14 checks (`clamav-official-signatures-2026-12-12.md`). That is local official-signature evidence, not staging and not CI; the staging run and the hosting egress or mirror decision remain open.
- **Signature names** of detections are logged by clamd but not yet carried into the audit entry.
- **Throughput under load** (concurrent scans, clamd limits) belongs to the load-limits work.
- **Licence:** ClamAV is GPL-2.0. It runs as a separate service reached over a socket and is not linked into the product. To be confirmed in the licence review with CI's SBOM check.
