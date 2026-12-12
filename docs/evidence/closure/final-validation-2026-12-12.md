# Final local validation of the MS-2 and MS-3 release (12 Dec 2026)

**Evidence level: local.** Every check below ran in the build container on 12 Dec 2026 between 15:52 and 16:10 UTC against the integrated `develop` state `4fe5710` (PRs 23 to 62). None of it is CI evidence: GitHub Actions refuses every job for billing (exception D-26).

## Results

| Check | Command | Result |
|---|---|---|
| Install | `pnpm install --frozen-lockfile` | OK |
| Lint (packages and root: Prettier, ESLint, RTL, synthetic fixtures, links, provider names) | `pnpm lint` | pass |
| Type check | `pnpm typecheck` | pass |
| Unit tests | `pnpm test` | core 495, UI 69, i18n 24, web 17 passed (605) |
| Build | `pnpm build` | 5 of 5 packages |
| Module boundaries | `pnpm deps:check` | pass |
| Secret patterns | `pnpm secrets:check` | pass |
| Core integration (PostgreSQL 16 + pgvector, fresh database, app role) | `pnpm test:integration` | 201 passed, 1 skipped |
| AI service lint and types | `ruff check`, `ruff format --check`, `mypy` | clean (79 files) |
| AI service tests (real clamd with test signatures, Tesseract, pinned ONNX NER and BGE-M3) | `pytest` with `MAKANNA_TEST_CLAMD_PORT`, `MAKANNA_NER_MODEL_DIRS`, `MAKANNA_EMBEDDING_MODEL_DIR` | 499 passed, 0 skipped |
| Storybook, axe and visual regression (ar/en) | `pnpm --filter @makanna/ui test:visual` | 80 passed |
| Web prototype journeys, axe, security headers | `pnpm --filter @makanna/web test:e2e` | 4 passed |
| Portable staging, signed release `r8` built from `4fe5710` (key mode, local key) | `infra/staging/deploy.sh r8` | signatures verified, deployed, 11 of 11 smoke checks including audit chain (`staging-deploy-r8-2026-12-12.txt`) |
| Sign-in and increment journeys against `r8` (Keycloak, core, AI, web; ar/en, axe) | `playwright.journeys.config.ts` | 8 passed, 2 skipped (idle-timeout journeys run separately); includes the admin ranked list, its audit rows and 403 for other roles (`journeys-r8-2026-12-12.txt`) |
| OpenTofu and staging scripts | `infra/tofu/check.sh`, `shellcheck`, `actionlint` | 4 configurations valid, 5 of 5 contract tests, Compose matches the 5 declared services; shellcheck and actionlint clean |
| Licences | `scripts/check-licences.mjs`, `apps/ai-service/scripts/check_licences.py` | pass: 197 JS production versions, 32 Python product packages, with the D-22 exceptions |
| Secret scan, history | `gitleaks git` (8.28) | no leaks |
| Secret scan, working tree | `gitleaks dir` | 17 matches, all in git-ignored build output (`apps/web/.next/`, `packages/ui/storybook-static/`: per-build Next.js preview keys and bundled library code); nothing tracked |
| Dependency audit, production | `pnpm audit --prod`, `pip-audit` | no known vulnerabilities |
| Dependency audit, development | `pnpm audit` | 23 advisories, all in development tools (Vitest 2 with Tinypool and Vite, `@redocly/cli` → Faker); not shipped in images; upgrade tracked |
| SBOM (CycloneDX 1.6) | `pnpm licenses list --prod`; `cyclonedx-py` 7.2.1 | `sbom-js-production-final-2026-12-12.cdx.json` (197 components), `sbom-ai-service-final-2026-12-12.cdx.json` (32 components) |

The Keycloak image of `r8` is the `r7` image retagged: its inputs (`infra/keycloak/`, `infra/docker/keycloak.Dockerfile`) are identical between the two builds, and the Keycloak base image registry is not reachable from the build container.

## Not run

| Check | Why |
|---|---|
| GitHub Actions CI (all jobs) | Billing refusal (D-26) |
| CodeQL | Needs GitHub Actions; cannot run in the build container |
| GitHub dependency review, syft SBOM action | Needs GitHub Actions |
| `cd.yml` on `main` (A-12) | Needs GitHub Actions |
