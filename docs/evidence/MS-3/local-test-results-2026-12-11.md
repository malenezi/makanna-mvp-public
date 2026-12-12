# Local test results, 11 Dec 2026 (interim evidence, not a substitute for CI)

Branch `feature/T-04-cv-erasure-on-withdrawal` (stacked on PR 41). GitHub Actions cannot start jobs (account billing), so these local runs are interim evidence only; the required CI checks must still pass on the latest PR heads before any merge.

Environment: local PostgreSQL 16 (throwaway databases), Node 22, pnpm, Python under uv; synthetic data only.

| Check | Command | Result |
|---|---|---|
| Core unit | `pnpm exec vitest run` (apps/core-api) | 18 files, 407 passed |
| Core integration | `pnpm test:integration` against a fresh database | 14 files, 134 passed, 1 skipped (pre-existing skip) |
| CV erasure (new) | `vitest … test/integration/cv-erasure.int.test.ts` | 10 passed |
| Migration 0014 | apply all, apply `0014_cv_erasure.down.sql`, re-apply `0014_cv_erasure.sql` | clean |
| i18n | `pnpm --filter @makanna/i18n test` | 24 passed |
| AI service | `uv run pytest`, `ruff check`, `mypy` | 25 passed; ruff clean; mypy clean (23 files) |
| Typecheck, lint, Prettier | `pnpm typecheck`, `pnpm lint` | pass |
| Root checks | `pnpm lint:root` (RTL, synthetic fixtures, links) | pass |
| Secret scan, dependency rules | `node scripts/check-secrets.mjs`, `pnpm deps:check` | pass |

Evening update (branch `feature/T-05-01-contract-tests`, stacked on PR 42): AI service `pytest` 34 passed, including 9 Schemathesis contract tests (`tests/test_contract.py`, Schemathesis 4.35, dev dependency only); ruff and mypy clean. The contract tests exercised 202, 200, 400, 401, 404, 405 and 409 responses and found one defect, fixed: a request body that was not valid text returned 500 instead of 400.

Not run here: browser journeys for this change (no screen changed), real-model inference (pending; deterministic stand-ins only).
