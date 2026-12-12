# Portable staging, CD and rollback (T-11-06, T-11-07, criterion A-12)

Status: **built; verified locally on 12 Dec 2026; not yet run in GitHub Actions** (Actions refuses jobs until billing is restored). Nothing here is CI evidence. A-12 stays open until `cd.yml` has run on `main` and passed.

## Criterion

A-12 (`execution-plan.md`): CD deploys `main` to portable staging; smoke and end-to-end tests pass; rollback to the previous image is demonstrated; `tofu validate` passes without provisioning.

## What was built

| Part | Where | What it does |
|---|---|---|
| Images | `infra/docker/{web,core-api,ai-service,keycloak}.Dockerfile` | Production builds of the four images. The AI image carries Tesseract (ara, eng) and the `ner`, `embeddings` and `ocr` extras; models are mounted read-only, never baked in. An optional `build_ca` build secret serves build hosts behind a TLS-inspecting proxy; CI does not use it |
| Packaging and signing | `infra/staging/package.sh` | `docker save` per image, then `cosign sign-blob` with a bundle: keyless (GitHub OIDC identity of `cd.yml` on `main`) or with a key |
| Stack | `infra/staging/compose.yaml` | PostgreSQL 16 + pgvector, Valkey, ClamAV (images pinned by digest), Keycloak on PostgreSQL, migrations as the schema owner, core API and worker as the application role (RLS applies), AI service with production-trust scanning, web. Loopback ports only |
| Deploy | `infra/staging/deploy.sh` | Verifies every archive (fails closed), loads it, checks the loaded tag, generates per-host secrets outside the repository, starts the stack, runs the smoke tests, restores the previous release automatically when the start or a smoke check fails |
| Smoke tests | `infra/staging/smoke.sh` | 11 checks: Keycloak realm, core live and ready, RFC 9457 problem for anonymous calls, AI ready with models, scanner trust `production`, Arabic RTL and English LTR on the first byte, CSP header, audit hash chain intact, running images carry the release tag |
| Rollback | `infra/staging/rollback.sh` | One step: re-verifies and redeploys the previous release, then the smoke tests |
| Journeys overlay | `infra/staging/compose.e2e.yaml` | For automated journeys only: OTP sink on the host, database on `127.0.0.1:5433` |
| CD | `.github/workflows/cd.yml` | On push to `main` (and manual dispatch): builds and signs the release, stores it in the Actions cache for the next run, restores the previous release from the cache (or builds the previous commit), deploys previous then current, runs smoke tests and the browser journeys, rolls back and runs the smoke tests again |
| IaC | `infra/tofu` | Provider-neutral modules (`environment`, `services`, `data-stores`) and the `portable-staging` root; no provider, no resource. `check.sh`: fmt, validate, 5 contract tests, agreement with `compose.yaml` |
| CI | `.github/workflows/ci.yml` job `iac` | Runs `infra/tofu/check.sh` and ShellCheck on the staging scripts |
| Runbook | `infra/staging/README.md` | Deploy, rollback, daily audit-chain check, logs, limits |

## Local verification, 12 Dec 2026 (one cloud container, Docker 29, no cloud account)

Raw output: `staging/local-run-2026-12-12.txt`; deployment history: `staging/deploy-log-2026-12-12.txt`.

| Check | Result |
|---|---|
| Clean deploy of release r2 (fresh database): migrations 0000–0021, synthetic taxonomy, 11 smoke checks | Passed |
| Deploy of release r3 over r2 | Passed; r3 live, r2 previous |
| Browser journeys (increments 1 and 2, ar/en) against r3 | 7 passed; 2 idle-timeout journeys skipped by design (they need a 6-second session timeout; CI runs them in the `keycloak` job) |
| `rollback.sh` r3 → r2 | Passed in 59 s, smoke tests passed, running images r2 |
| Release r4 with a web image that exits at start | Start failed, automatic rollback to r2, smoke tests passed |
| Archive with one byte appended (`web.tar`) | Refused: signature check failed; release store unchanged |
| Archive without a signature bundle | Refused before loading |
| AI service in staging | Ready: ClamAV 1.5.5 with official signatures (daily 28209, built 12 Dec 2026 06:27 UTC, downloaded from database.clamav.net that morning), NER (CAMeL-Lab MSA NER, dslim BERT NER) and BGE-M3 at their pinned revisions |
| Audit chain verification inside staging | Passed after the journeys (`verify-cli`, chain head anchored) |
| `infra/tofu/check.sh` (OpenTofu 1.9.1) | fmt clean, 4 configurations valid, 5 of 5 contract tests passed, Compose implements the 5 declared services; a deliberately missing setting is reported |
| ShellCheck 0.10.0 (`-S warning`) and actionlint 1.7.7 | Clean on the staging scripts and `cd.yml` |

## Differences between this local run and CD

These are why the run above is local evidence only.

- **Releases r2, r3, r4 are the same build** under different tags (r4 with a broken web start command). The rollback mechanism, the signature gate and the automatic rollback are shown; a rollback between two different commits is shown only when CD runs on `main`.
- **Keycloak image**: the local network refuses quay.io and Maven Central, so the local Keycloak image was assembled from the same Keycloak 26.0.8 distribution and the same prebuilt SPI jar, not by `keycloak.Dockerfile`. CD builds it with the Dockerfile.
- **Signing**: locally with an ephemeral key (`cosign-key`, no transparency log); CD signs keylessly.
- **ClamAV updates**: the signatures volume was seeded with the official files downloaded that morning, and `CLAMAV_NO_FRESHCLAMD=true` because the container cannot reach the mirror here. CD lets freshclam update. The update, reload and engine-down checks in `docs/evidence/MS-3/clamav-staging-template.md` remain for the CD or CI runner.
- **Base images** were pulled through `mirror.gcr.io` (Docker Hub rate limit); the digests are the ones pinned in `compose.yaml`.

## Points for review

- **Keyless signing writes to a public log.** The Sigstore transparency log then shows the repository and workflow name, the commit and the archive digests. The repository name already appears in the public copy. To avoid the log, add the repository secrets `COSIGN_PRIVATE_KEY`, `COSIGN_PASSWORD` and `COSIGN_PUBLIC_KEY`; `cd.yml` then signs with the key and writes nothing to the log.
- **Actions minutes.** One CD run builds four images, may build the previous commit on a cache miss, prepares the models on a cache miss (about 3 GB, cached afterwards) and runs the stack: expect 40–70 minutes per push to `main`. Pushes to `main` are rare (develop → main promotions).
- **Actions cache.** Models (about 3 GB) and the last release (about 3 GB) stay within the free 10 GB cache; older releases are evicted first.

## Limits that stay open

- In-Kingdom staging, UAT and production are provisioned by the implementing company after contracting (D-02); provider modules go under `infra/tofu/<provider>/`.
- KMS-managed keys (T-11-03) wait for the provider; portable staging keeps keys in the per-host secrets file.
- S3 storage adapter (R-5); portable staging uses the local-volume adapter.
- Keycloak runs in development mode over loopback HTTP in portable staging.
- Backups and restore drills: T-11-09 (not in MS-2).
