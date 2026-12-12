# Portable staging (runbook)

One host, Docker Compose, synthetic data only, no cloud account (T-11-06, T-11-07; D-02 defers hosting). The same signed image archives that CD builds are deployed here; in-Kingdom staging, UAT and production are provisioned by the implementing company from `infra/tofu` after contracting.

## What runs

PostgreSQL 16 + pgvector, Valkey, ClamAV (official signatures), Keycloak (realm import, PostgreSQL), the core API, the outbox worker, the AI service (ClamAV scanning, ONNX NER masking, BGE-M3 embeddings, Tesseract OCR, all local) and the web app. Every port listens on `127.0.0.1` only.

## Prerequisites

- Docker with Compose v2, `cosign`, `jq`, `curl`, `openssl`.
- Model files under `$MAKANNA_MODELS_DIR`: `ner/camel-msa-ner`, `ner/dslim-bert-base-ner` (from `infra/ner/prepare_models.py`) and `bge-m3` (from `infra/embeddings/prepare_bge_m3.py`). The AI service checks their manifests at start and is not ready without them.
- A release: one directory with `keycloak.tar`, `core-api.tar`, `ai-service.tar`, `web.tar` and a cosign bundle beside each (`<app>.tar.bundle`), produced by `package.sh`.

## Deploy

```bash
MAKANNA_MODELS_DIR=/srv/makanna/models infra/staging/deploy.sh <release> <artifacts-dir>
```

1. Each archive is verified (`MAKANNA_VERIFY=cosign-keyless`: signed by `cd.yml` on `main`; or `cosign-key` with `MAKANNA_COSIGN_PUBKEY`). A missing, unsigned or altered archive stops the deployment and leaves nothing behind.
2. Per-host secrets are generated once in `$MAKANNA_STAGING_HOME/secrets.env` (default `~/.makanna-staging`, mode 700). They never enter the repository.
3. Platform services start; the database roles exist; Keycloak imports the realm; migrations and the synthetic taxonomy run as the schema owner (`--if-absent` makes them repeatable); the services run as the application role, so row-level security applies.
4. `smoke.sh` checks Keycloak, core liveness and readiness, a problem document for anonymous calls, AI readiness with a production-trust scanner and the models, Arabic RTL and English LTR on the first byte, the CSP header, the audit hash chain, and that every running image carries the release tag.
5. If the start or any smoke check fails, the previous release is redeployed automatically. Otherwise the release becomes `current` and the one before it `previous`; only those two are kept.

`MAKANNA_STAGING_E2E=1` adds `compose.e2e.yaml` for automated journeys: one-time codes go to a sink on the host and PostgreSQL listens on `127.0.0.1:5433`. Use it only on a host that holds synthetic data.

## Roll back

```bash
infra/staging/rollback.sh
```

One step: the `previous` release is verified again and redeployed, then the smoke tests run. Migrations are expand/contract, so the previous release runs against the current schema.

## Daily checks

Schedule the audit chain verification once a day (it also anchors the chain head):

```cron
15 3 * * * docker compose -p makanna-staging exec -T core-api node dist/modules/audit/verify-cli.js
```

A non-zero exit means the chain is broken; treat it as a security incident.

## Logs and state

- `$MAKANNA_STAGING_HOME/deploy.log`: every VERIFIED, REFUSED, DEPLOYED, START FAILED, SMOKE FAILED, AUTO ROLLBACK, ROLLBACK and LIVE event.
- `docker compose -p makanna-staging logs <service>`: structured JSON, no personal data or CV text.

## Limits of portable staging

- Keycloak runs in development mode over HTTP on the loopback interface; hosted environments use production mode behind TLS.
- Keys come from the secrets file, not a KMS (T-11-03 waits for the provider).
- Files use the local-volume storage adapter; the S3 adapter is open (R-5).
- One host: no high availability, no backups. Backup and restore drills belong to T-11-09.
