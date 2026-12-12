# ClamAV with official signatures: local run (12 Dec 2026)

**Evidence level: local official-signature verification, not a staging host and not CI.** Real official ClamAV signatures from `database.clamav.net` and real update behaviour, on the build container (no Docker, no cloud resources, no cost, synthetic files only). The Docker compose staging run (`clamav-staging-template.md`) is still to be done.

The user approved adding `database.clamav.net` to this environment's network allowlist on 12 Dec 2026 (08:44 UTC).

| Field | Value |
|---|---|
| Date and time | 12 Dec 2026, 11:49 Asia/Riyadh (08:49 UTC) |
| Machine | Claude Code cloud build container, Ubuntu, no Docker |
| Script | `infra/clamav/staging/check_staging.py --runtime native` (this PR) |
| Engine | ClamAV 1.5.5 (Ubuntu package) |
| Signatures | main.cvd v63, daily.cvd v28209 (Sat 12 Dec 2026 06:27:29), bytecode.cvd v339; each with its `.sign` file, fetched by freshclam 1.5.5 |
| clamd | `127.0.0.1:3311`, settings as `infra/clamav/staging/clamd-native.conf` |
| AI service | `MAKANNA_AI_ENVIRONMENT=staging` (production trust rules: test signatures and the development stand-in refused), port 8100 |
| Raw output | `clamav-official-signatures-2026-12-12.jsonl` (versions and verdicts only) |

| Check | Expected | Observed | Pass |
|---|---|---|---|
| official-signatures-loaded | daily version and date in `VERSION` | `ClamAV 1.5.5/28209/Sat Dec 12 06:27:29 2026` | yes |
| readiness-with-official-signatures | 200, `trust: production` | 200, `trust: production` | yes |
| blocked: eicar-plain | `FOUND` | `Eicar-Test-Signature FOUND` | yes |
| blocked: eicar-in-pdf (EICAR as a PDF attachment) | `FOUND` | `Eicar-Signature FOUND` | yes |
| blocked: eicar-in-docx | `FOUND` | `Eicar-Test-Signature FOUND` | yes |
| clean: cv-ar, cv-en, cv-mixed, cv-scanned | `OK` | `OK` for all four | yes |
| update-and-reload | freshclam 0 or 1, `RELOADING`, still blocks EICAR | freshclam 0, reloaded, EICAR still found | yes |
| update-source-unreachable-keeps-current-signatures | offline freshclam fails, EICAR still blocked | freshclam exit 11 (update source unreachable), EICAR still found | yes |
| engine-down-fails-closed | readiness 503 | 503, `ConnectionRefusedError` | yes |
| engine-recovers | readiness 200 | 200, `trust: production` | yes |
| stale-signatures-refused-when-older-than-limit | `SIGNATURES_STALE` with a 1 h limit | `REFUSED SIGNATURES_STALE` (signatures were 2 h 20 min old, so conclusive) | yes |

Result: **14 of 14 checks passed.**

## Finding fixed in this run

The first run passed 13 of 14. EICAR bytes appended after a PDF scanned clean, because the official EICAR signature is anchored at the start of a file, as the EICAR standard requires. The scanner was right and the sample was wrong: the locally built test signatures match anywhere, which hid this. The PDF check now embeds EICAR as a PDF attachment, which ClamAV extracts and detects (`Eicar-Signature FOUND`). The appended sample is still printed as information only.

## What this does not show

- It is not the staging host (T-11-06) and not CI. The Docker compose run remains open.
- It does not test real malware samples; only the EICAR test file and synthetic CVs.
- Signature freshness in production depends on an update schedule and monitoring at deployment (doc 23 §12).
