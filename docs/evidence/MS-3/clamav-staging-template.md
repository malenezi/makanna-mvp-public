# ClamAV staging verification (template, not yet run)

Status: **staging run not done.** A run with official signatures on a local container without Docker passed 14 of 14 checks on 12 Dec 2026 (`clamav-official-signatures-2026-12-12.md`); that is local official-signature evidence, not staging evidence. This template stays for the Docker compose run on a developer machine or a CI runner once billing is restored. Nothing below is staging evidence until this file is filled from a real run.

| Field | Value |
|---|---|
| Date and time (Asia/Riyadh) | |
| Machine | developer machine / CI runner (no cloud resources) |
| Repository commit | |
| clamav image digest | `sha256:cc5dfc094ba3afcec914ce00a860e9263d24ac6625131fc69c943cdd2bae5f56` (tag 1.5, 11 Dec 2026) |
| Engine and signature version (`VERSION`) | |
| Command | `python3 -I infra/clamav/staging/check_staging.py` |

| Check | Expected | Observed | Pass |
|---|---|---|---|
| official-signatures-loaded | daily version and date in `VERSION` | | |
| readiness-with-official-signatures | 200, `trust: production` | | |
| blocked: eicar-plain, eicar-in-pdf, eicar-in-docx | `FOUND` | | |
| clean: four synthetic fixture CVs | `OK` | | |
| update-and-reload | freshclam 0 or 1 (already current), `RELOADING`, still blocks EICAR | | |
| update-source-unreachable-keeps-current-signatures | offline freshclam fails, EICAR still blocked | | |
| engine-down-fails-closed | readiness 503 | | |
| engine-recovers | readiness 200 | | |
| stale-signatures-refused-when-older-than-limit | `SIGNATURES_STALE` with a 1 h limit (inconclusive if the signatures are under an hour old) | | |

Attach the raw JSON output next to this file as `clamav-staging-<date>.json`. It contains versions and verdicts only; there are no personal data and no file contents.
