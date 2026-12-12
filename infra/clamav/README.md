# ClamAV for development and CI (MS-3 PR 49)

The AI service scans every file with the real ClamAV engine (`clamd`, INSTREAM over TCP) before any parser runs. In development and CI, clamd loads **test signatures only**: the EICAR test file and one synthetic marker, built by `make-test-signatures.py`. The official signature mirrors (`database.clamav.net`) are not reachable from this environment.

Scans against test signatures are recorded as `scanTrust: test-signatures`. They prove the engine path and the failure modes. They are **not malware protection**. The AI service accepts them only when `MAKANNA_AI_ALLOW_TEST_SIGNATURES=true` in `development` or `test`, and core refuses any scan that is not `production` when it runs in production.

Run locally (Ubuntu):

```sh
sudo apt-get install -y clamav-daemon
python3 -I infra/clamav/make-test-signatures.py /tmp/makanna-clamav/db
clamd -c infra/clamav/clamd-test.conf &
# AI service: MAKANNA_AI_CLAMD_HOST=127.0.0.1 MAKANNA_AI_ALLOW_TEST_SIGNATURES=true
# Real-engine tests: MAKANNA_TEST_CLAMD_PORT=3310 uv run pytest tests/test_clamav.py
```

**Production** (staging, T-11-06) needs:

- official signatures kept current by `freshclam` from `database.clamav.net` or an approved mirror. This needs an egress or mirror decision when hosting is contracted;
- `MAKANNA_AI_CLAMD_MAX_SIGNATURE_AGE_HOURS` set (provisional default 48). Older signatures refuse every file.

ClamAV is GPL-2.0 and runs as a separate service, reached over a socket. It is not linked into the product.

## Staging check with official signatures (blocker 3, no cost)

`staging/compose.yaml` is the minimum isolated environment for validating official signatures and update behaviour. It runs on any machine with Docker and internet access, such as a developer machine, or a CI runner once Actions billing is restored. It provisions no cloud resources and uses synthetic files only.

```sh
docker compose -f infra/clamav/staging/compose.yaml up -d --build
python3 -I infra/clamav/staging/check_staging.py > clamav-staging-evidence.json
docker compose -f infra/clamav/staging/compose.yaml down -v
```

The script checks:

- official signatures load and readiness is 200 with production trust rules;
- EICAR is blocked as a plain file, inside a PDF and inside a DOCX;
- the synthetic fixture CVs scan clean;
- `freshclam` plus `RELOAD` keeps scanning;
- an unreachable update source keeps the current signatures in use;
- clamd down gives readiness 503, and readiness recovers when clamd returns;
- signatures older than the configured age are refused.

Record the output as **staging verification** in `docs/evidence/MS-3/clamav-staging-template.md`. Keep it separate from the local results with test signatures.

### Without Docker (`--runtime native`)

The same checks can drive a clamd and an AI service started by hand, for a machine without Docker. The output is labelled **local official-signature verification (not a staging host)**: real official signatures and real update behaviour, but not a staging deployment.

```sh
mkdir -p /tmp/makanna-clamav-official/db && chown -R clamav /tmp/makanna-clamav-official
freshclam --config-file=infra/clamav/staging/freshclam-native.conf
clamd -c infra/clamav/staging/clamd-native.conf
# AI service with production trust rules, on port 8100:
(cd apps/ai-service && MAKANNA_AI_ENVIRONMENT=staging MAKANNA_AI_CLAMD_HOST=127.0.0.1 \
  MAKANNA_AI_CLAMD_PORT=3311 MAKANNA_AI_SERVICE_SECRET=<local secret> \
  uv run --no-dev uvicorn makanna_ai.main:app --port 8100 &)
CLAMD_CONF=infra/clamav/staging/clamd-native.conf \
  CLAMD_PIDFILE=/tmp/makanna-clamav-official/clamd.pid \
  FRESHCLAM_CONF=infra/clamav/staging/freshclam-native.conf \
  python3 -I infra/clamav/staging/check_staging.py --runtime native
```

The first native run (12 Dec 2026) passed 14 of 14 checks: `docs/evidence/MS-3/clamav-official-signatures-2026-12-12.md`.

The official EICAR signature is anchored at the start of a file, as the EICAR standard requires. EICAR bytes appended after a PDF therefore scan clean with official signatures; the PDF check embeds EICAR as a PDF attachment instead, which ClamAV extracts and detects. The locally built test signatures match anywhere, so they are not a guide to this.
