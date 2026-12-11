# MAKANNA (مكنا) MVP

Privately run Saudi employment-matching platform: a vacancy is a file, matching is skills-based and explained, a specialist approves every shortlist before an employer sees it, and every decision is audited. **A private initiative; not a government entity.** This repository contains **synthetic data only**.

> This is the public copy of the MAKANNA working repository, published with a fresh history. Some documents are replaced by short notes; see [PUBLIC_COPY.md](PUBLIC_COPY.md).

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js app: four experiences (seeker, employer, reviewer, admin), Arabic default, SSR `lang`/`dir` |
| `apps/core-api` | NestJS modular monolith: health, RFC 9457 errors, PII-scrubbed logs, Drizzle migrations |
| `apps/ai-service` | Python FastAPI AI service (uv, ruff, mypy, pytest) and the synthetic data generator |
| `packages/contracts` | OpenAPI 3.1 contracts and generated types |
| `packages/ui` | Direction A design tokens, self-hosted IBM Plex Sans Arabic, contrast tests |
| `packages/i18n` | Arabic plurals (six CLDR categories), dates (Gregorian/Hijri, Riyadh time), message catalogues |
| `packages/config` | Shared TypeScript config |
| `infra/docker` | Local stack: PostgreSQL 16 + pgvector, Valkey, Keycloak, MinIO, Mailpit, ClamAV |
| `infra/keycloak`, `infra/tofu` | Realm import; IaC (empty until the cloud choice is approved) |
| `docs/` | Product blueprint (docs 01–23), decision log, evidence packs |

## Start

```bash
corepack enable && pnpm install
cp .env.example .env            # fill local-only values; never commit .env
pnpm stack:up                   # optional local services
pnpm test && pnpm typecheck && pnpm build
cd apps/ai-service && uv sync && uv run pytest
```

## Rules

Read `CLAUDE.md` first. Branches: protected `main`, integration `develop`, work on `feature/*` through pull requests. Never commit secrets, credentials or real personal data; CI blocks them.
