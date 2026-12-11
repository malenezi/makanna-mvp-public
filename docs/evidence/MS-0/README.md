# MS-0 evidence pack · Foundation

Date: 10 Dec 2026 · Repository: `malenezi/makanna-mvp` (private) · Data: synthetic only · Cloud: none provisioned.

## 1. Checks run (local, Node 22, Python 3.13)

| Check | Command | Result |
|---|---|---|
| Format | `prettier --check .` | Pass |
| Lint (TS, scripts) | `pnpm lint`, `eslint scripts` | Pass |
| Typecheck (strict) | `pnpm typecheck` | Pass |
| Unit and HTTP tests | `pnpm test` | **57 passed** (i18n 16, ui 32, core-api 9) |
| Build | `pnpm build` | Pass (web prerenders `/ar`, `/en`) |
| Module boundaries | `pnpm deps:check` | Pass, no violations |
| RTL lint | `node scripts/check-rtl.mjs` | Pass; negative test caught `margin-left` |
| Synthetic fixture scan | `node scripts/check-synthetic-fixtures.mjs` | Pass; negative test caught a valid-checksum ID, a non-reserved phone and a real email domain |
| Secret scan | `node scripts/check-secrets.mjs` (+ gitleaks in CI) | Pass |
| OpenAPI | `redocly lint` | Both contracts valid |
| Python | `ruff check`, `ruff format --check`, `mypy --strict`, `pytest` | Pass; **12 passed** |
| SSR smoke test | `next start`, `curl /ar`, `/en`, `/` | `<html lang="ar" dir="rtl">`, `<html lang="en" dir="ltr">`, `/` → `/ar`, security headers present |
| Contrast (WCAG 2.1 AA) | `packages/ui` tests | All text/background token pairs ≥ 4.5:1 |

Logs: `turbo-run.log`, `python-tests.log`. The database migration and append-only audit check run in CI (job *Integration*) because Docker Hub rate-limited the local image pull.

## 2. Task status

| Task | Status | Delivered | Remaining (carried to the task, not dropped) |
|---|---|---|---|
| T-01-01 Monorepo, repo governance | Done* | pnpm + Turborepo, strict TS, ESLint, Prettier, EditorConfig, husky pre-commit, CODEOWNERS, PR template, SECURITY.md; `main` + `develop` | *Branch protection and scanning per §3 |
| T-01-02 Local stack | Done | Compose: Postgres 16 + pgvector, Valkey, Keycloak (realm import, provisional roles), MinIO, Mailpit, ClamAV; credentials only from `.env` | — |
| T-01-03 core-api skeleton | Partial | Health (live/ready), pino JSON logs with redaction, RFC 9457 filter, module folder template | OpenTelemetry and typed config module (MS-1, with the first domain module) |
| T-01-04 ai-service skeleton | Partial | uv, FastAPI, ruff, mypy strict, pytest, health, problem details, settings (provider configurable) | OpenTelemetry |
| T-01-05 web skeleton | Done | App Router, `[locale]` with `/ar` default, next-intl, SSR `lang`/`dir`, route groups (public, auth, seeker, employer, reviewer, admin), security headers | — |
| T-01-06 contracts | Partial | OpenAPI 3.1 `core.yaml`, `ai.yaml`, Problem schema, lint, TS type generation script | Nest validation codegen, error-code catalogue, `x-permission` extension (with first endpoints) |
| T-01-07 Migrations, schemas, roles | Done | Schemas core, ref, audit, reporting, outbox; roles `app_rw`, `app_audit_writer`, `app_reporting`; append-only audit (BR-08); pgvector; Drizzle schema and runner | — |
| T-01-08 CI/CD | Done* | CI: format, lint, boundaries, typecheck, tests, build, Python, Postgres integration, gitleaks, secret scan, SBOM (CycloneDX), licence policy (dependency review), fixture scan; CodeQL; CD skeleton builds images only; Dependabot | *Dependency review and CodeQL depend on GitHub code-security availability for private repos (§3) |
| T-01-09 Synthetic data generator | Partial | Deterministic seeker generator: reserved phone range, IDs that fail the checksum, `.test` emails, `synthetic: true` flag | CV documents (DOCX/PDF), vacancies, establishments, adversarial cases, graded reference sets (MS-1, with CF-13 rubric) |
| T-01-10 Module template | Done | `pnpm new:module <name>` creates module, public `index.ts`, README | — |
| T-02-01 Tokens | Done | `tokens.ts` single source, CSS variables, Figma variables JSON; drift test | Tailwind preset when Tailwind is adopted in MS-1 |
| T-02-02 Fonts | Partial | IBM Plex Sans Arabic 400/500/600, Arabic + Latin subsets, self-hosted, OFL licence; ar/en line heights | IBM Plex Sans / Mono, full type scale |
| T-02-03 Lint rules | Partial | Physical-direction ban (CSS and utility classes); catalogue key parity test (en = ar) | `no-raw-text` AST rule |
| T-02-10 i18n utilities | Partial | `formatArabicPlural` (six categories, dual cases), numbers (Latin default), dates (Gregorian/Hijri, Asia/Riyadh), direction | Relative time, `<Bdi>`/`<Ltr>` components |
| T-02-13 Direction A applied | Partial | Tokens, focus ring, gradient restricted to the band; contrast tests | Storybook themes and brand-rules lint (with the component library, MS-1) |
| T-11-02 PII scrubber | Done | TypeScript (pino) and Python (logging filter), both tested | — |
| T-11-14 Reporting and warranty | Done | `node scripts/weekly-report.mjs` template; warranty log shell | — |
| T-00-01 Decision log | Done | `docs/governance/DECISION_LOG.md`: OD-01…OD-26 with owner, gate, status; D-01/D-02; CF-12/13/14 | — |

## 3. Repository governance

Recorded after push; see the status report in the thread and `docs/14_PROJECT_STATUS.md`.

## 4. Rules respected

Synthetic data only; no secrets committed (scanned); no behaviour for OD-25/OD-26; reviewer model and AI provider configurable; no cloud resources; no external human participation.
