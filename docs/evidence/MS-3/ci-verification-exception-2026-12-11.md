# Temporary verification exception: PRs 33 to 44 merged into `develop` without CI (11 Dec 2026)

**Status: open. Required CI has not run on this code.** This is a temporary exception, recorded as D-13. It is not a successful CI run, and local results do not replace CI.

## Authority and scope

Prof. Mamdouh, 11 Dec 2026 (16:15 UTC), authorized merging PRs 33 to 44 into `develop` in dependency order while GitHub Actions refuses every job for account billing ("(GitHub Actions billing refusal; exact message withheld in the public copy)"). The merge was conditional on a full review and on every available local check passing. Not authorized: any change to `main` or a sync of the public repository. Both wait for CI to be restored and the required checks to pass on the consolidated code.

## What was checked locally on the integrated head (`73e2f83`, the PR 44 head = all of 33 to 44)

| Check | Result |
|---|---|
| Stack | Linear: each PR's base is the previous head, 33's base is `develop` `cc33a6e`; fast-forward, no conflicts |
| Diff review (165 files) | No credentials, keys, `.env` files or binaries; secrets only as empty `.env.example` entries; contact data only in reserved synthetic ranges, except a pre-existing sequential test number used to prove PII refusal |
| Install, typecheck, lint, Prettier, root checks (RTL, synthetic fixture scan, links), secret scan, dependency rules, build | Pass |
| Unit tests | core-api 407, web 17, ui 69, i18n 24: all pass |
| Integration (PostgreSQL 16, fresh database) | 134 passed, 1 skipped (pre-existing skip); audit chain verified (140 events) |
| Migrations 0006 to 0014 | Applied on a fresh database, all nine reverted in reverse order, re-applied: clean. Also applied on top of the existing local database |
| API contracts | Redocly lint of `core.yaml` and `ai.yaml`: valid (6 pre-existing warnings); permission-matrix tests in the unit suite; Schemathesis contract tests of the AI service |
| AI service | ruff, ruff format, mypy strict: clean; pytest 109 passed |
| Cross-service | Real core API and AI service with a shared ephemeral key: signed job submission 202, unsigned 401, AI result posted back with a signature, accepted by core, job state and audit entry (`ai_job.failed`, model version) recorded |
| Sign-in end-to-end on Keycloak 26 | 11 passed |
| Browser journeys (ar/en, axe) | Increment journeys 7 passed; idle-timeout journeys 2 passed; prototype journeys 4 passed; Storybook axe and visual regression 80 passed |

## Not verified locally

- **CodeQL** (JavaScript/TypeScript and Python) and **gitleaks**, **SBOM and dependency licence review** as run by CI. Local substitutes: the repository secret scan and a manual licence review (the only new dependency is Schemathesis, MIT, dev-only, which pulls in Hypothesis, MPL-2.0, test tooling only).
- The CI environments themselves (container images, pgvector service image, Keycloak Docker image build).

## Closing the exception

Once billing is restored: run the full required checks on `develop` at or after this merge. If any fails, fix it on a feature branch and merge through a PR with green CI. Only then may a `develop` → `main` PR be opened for review, and the public copy synchronised.
