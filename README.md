# MAKANNA · مكنا

**An Arabic-first, skills-based recruitment platform where every shortlist is explained, approved by a human specialist, and traced from the vacancy to a confirmed joining.**

MAKANNA is a privately run Saudi initiative (منصة سعودية خاصة ذات نطاق وطني). It is not a government entity and implies no government endorsement, partnership or integration. This repository holds the MVP: product blueprint, design system, working code, tests and evidence. **All data in it is synthetic.**

| | |
|---|---|
| **Stage** | MVP build: MS-2 and MS-3 implemented (12 Dec 2026), not yet accepted; CI verification outstanding |
| **Status** | Foundation (MS-0) approved · MS-1 open pending Client scope approval and Gate 1 · MS-2 and MS-3 implemented with local evidence, not accepted · [current status](docs/14_PROJECT_STATUS.md) |
| **Start here** | [Documentation index](docs/README.md) · [Reading paths](#reading-paths) · [What is built](#what-is-built-so-far) |

> **Public copy.** This repository is the public, sanitized copy of MAKANNA's working repository, kept for sharing progress. A few commercial and legal documents are replaced by short notes: see [PUBLIC_COPY.md](PUBLIC_COPY.md) and the [repository policy](docs/governance/REPOSITORY_POLICY.md).

## Contents

- [The problem and the idea](#the-problem-and-the-idea)
- [How MAKANNA works](#how-makanna-works)
- [What is built so far](#what-is-built-so-far)
- [Reading paths](#reading-paths)
- [Find your way around](#find-your-way-around)
- [Run it locally](#run-it-locally)
- [Repositories and rules](#repositories-and-rules)

## The problem and the idea

Establishments that want to localize roles sustainably lack four things at once: comparable, structured vacancies; trustworthy understanding of Arabic CVs; shortlists they can explain and defend; and evidence of outcomes at the point where it matters, a confirmed joining rather than an offer.

MAKANNA answers each gap:

| Gap | MAKANNA |
|---|---|
| Free-text job ads | A **vacancy file** with a classification card: occupation, skills, level, context |
| Keyword search fails on Arabic | Arabic and English **skill extraction** linked to an approved taxonomy, with evidence from the CV |
| Opaque screening | A deterministic **composite score with at least three reasons**, and a **human reviewer who approves** every shortlist |
| Hiring counted at "offer" | An **eight-status pipeline** that ends at *Joined (confirmed)*, with six indicators computed from events |

It is not a job board, an applicant-tracking system, an HR suite or an automated decision-maker. Read more: [product context](docs/01_PRODUCT_CONTEXT.md).

## How MAKANNA works

```mermaid
flowchart LR
    V["Vacancy file<br/>employer confirms skills"] --> M["Explained match<br/>score + reasons"]
    C["Seeker profile<br/>consent, CV, confirmed skills"] --> M
    M --> R{"Reviewer<br/>approves or overrides"}
    R -->|approved only| E["Establishment<br/>interviews, offer"]
    E --> J["Joined (confirmed)"]
    J --> I["Indicators<br/>and audit trail"]
```

Four roles use one web application: **job seeker** (الباحث عن عمل), **employer** (ممثل المنشأة), **reviewer** (المختص) and **platform administrator** (المشرف). Eight rules hold everywhere and are proved by tests. The most important:

- No candidate data reaches an employer before a reviewer approves that candidate for that vacancy.
- The system never rejects anyone automatically; scores only order the reviewer's queue.
- Ranking is a deterministic score. Language models extract and phrase; they never rank.
- Nothing is processed before the seeker's consent, no text reaches a model unmasked, and everything stays in the Kingdom.
- Every state change, approval, override and consent event is audited.

The full list is in [CLAUDE.md §2](CLAUDE.md). Architecture: a modular monolith (NestJS) plus one AI service (Python), PostgreSQL with pgvector, all behind a single model gateway. See the [system architecture](docs/04_SYSTEM_ARCHITECTURE.md).

```mermaid
flowchart TB
    web["Web app · Next.js<br/>seeker · employer · reviewer · admin"] --> api["Core API · NestJS<br/>modules M01–M14"]
    api --> pg[("PostgreSQL 16 + pgvector")]
    api --> ai["AI service · FastAPI<br/>masking · extraction · embeddings · matching · explanations"]
    ai --> gw["Model gateway<br/>masking check · versions · cost caps"]
    gw --> models["Open models, in-Kingdom"]
```

## What is built so far

| Area | State | Evidence |
|---|---|---|
| Blueprint: 24 product, design and delivery documents | Working baseline; Client approval pending | [Docs index](docs/README.md) |
| Monorepo, CI (lint, types, tests, security scans, CodeQL), local stack | Done (MS-0) | [MS-0 evidence](docs/evidence/MS-0/README.md) |
| Design system `@makanna/ui`: tokens, Arabic and English components, Storybook with visual and accessibility tests | Built; state coverage in review | [Component states](docs/evidence/MS-1/component-states.md) |
| Web app shell for the four roles, with system states (denied, expired, maintenance) | Built | [MS-1 evidence](docs/evidence/MS-1/README.md) |
| Clickable prototype of six journeys, Arabic and English, desktop and mobile | Built; reviewed in validation round R1 | [Usability report](docs/ux/usability-report.md) |
| Core API and AI service skeletons: health, error format, PII-scrubbed logs, migrations, synthetic data generator | Built | [MS-0 evidence](docs/evidence/MS-0/README.md) |
| Preliminary model benchmark on synthetic data | In review | [Benchmark report](docs/ai/model-benchmark-report.md) |
| Identity and access (Keycloak, OTP, admin TOTP), tenant isolation (RLS), hash-chained audit, invitations, consents, establishments, vacancy file, seeker profile with CV (MS-2) | Implemented; local evidence, CI verification outstanding; not accepted | [MS-2 acceptance matrix](docs/evidence/MS-2/acceptance-matrix.md) |
| AI pipeline: ClamAV scanning, Arabic and English OCR, masking with NER, skill and vacancy extraction, local embeddings, deterministic matcher, grounded explanations, evaluation harness (MS-3) | Implemented; local evidence, CI verification outstanding; not accepted | [MS-3 acceptance matrix](docs/evidence/MS-3/acceptance-matrix.md) |
| Portable staging with signed releases, smoke tests and rollback; admin read-only ranked list | Implemented; demonstrated locally | [Closure report](docs/evidence/closure/ms2-ms3-closure-report.md) |
| Review workflow, pipeline, privacy requests, reporting | Planned, MS-4 to MS-8 | [Implementation plan](docs/21_IMPLEMENTATION_PLAN.md) |

**Known limitations.** All validation so far is simulated or automated; real-user testing, expert dataset grading and human acceptance testing are deferred scope items awaiting Client acceptance (CF-12, CF-13, CF-14). One severity-2 usability finding (F-03) is open and tracked to MS-4. No cloud environment exists yet; hosting is chosen after contracting. Work merged since 11 Dec 2026 has been checked locally only: GitHub Actions CI and CodeQL have not run on it yet.

## Reading paths

Each path takes about 15 minutes. Read in order.

**Executive and strategic readers**: concept, value, progress, decisions.
1. [Product context](docs/01_PRODUCT_CONTEXT.md), sections 1–6: vision, problem, value, objectives, scope
2. [Project status](docs/14_PROJECT_STATUS.md): what is designed, built, tested and outstanding
3. [Implementation plan](docs/21_IMPLEMENTATION_PLAN.md), section 2: the twelve milestones and gates
4. [MS-1 evidence pack](docs/evidence/MS-1/README.md): acceptance criteria and what is pending
5. [Gate 1 decision register](docs/governance/GATE1_DECISION_REGISTER.md): decisions the Client needs to make

**Product and business colleagues**: capabilities, users, journeys, rules.
1. [Product context](docs/01_PRODUCT_CONTEXT.md), sections 3–8: roles, capabilities, workflows
2. [MVP scope](docs/requirements/scope.md) and [user stories](docs/requirements/user-stories.md)
3. [Personas](docs/07_USER_PERSONAS.md) and [user journeys](docs/08_USER_JOURNEYS.md)
4. [Experience strategy](docs/17_EXPERIENCE_STRATEGY.md) and [screen catalog](docs/11_SCREEN_CATALOG.md)
5. [Reviewer operating models](docs/19_REVIEWER_OPERATING_MODELS.md) and [pipeline lifecycle](docs/18_PIPELINE_LIFECYCLE_VALIDATION.md)
6. [Open decisions and their UX impact](docs/16_OPEN_DECISIONS_UX_IMPACT.md)

**Technical colleagues**: architecture, code, AI, quality.
1. [System architecture](docs/04_SYSTEM_ARCHITECTURE.md) and [module catalog](docs/05_MODULE_CATALOG.md)
2. [Architecture decision records](docs/06_ARCHITECTURE_DECISIONS.md)
3. [Engineering rules for contributors](CLAUDE.md) and the [repository layout](#find-your-way-around)
4. [AI evaluation plan](docs/ai/evaluation-plan.md) and [benchmark report](docs/ai/model-benchmark-report.md)
5. [Threat model](docs/security/threat-model.md) and [data-flow and residency map](docs/security/data-flow-residency.md)
6. [Roadmap, definition of done and testing strategy](docs/12_IMPLEMENTATION_ROADMAP.md)

## Find your way around

| Path | What it holds |
|---|---|
| [`docs/`](docs/README.md) | Blueprint (docs 01–24), requirements, AI, security, privacy, UX, governance and evidence; start at the [index](docs/README.md) |
| [`apps/web`](apps/web) | Next.js app: four role experiences, Arabic by default (server-rendered `lang`/`dir`), clickable prototype at `/ar/prototype` |
| [`apps/core-api`](apps/core-api) | NestJS modular monolith: health, RFC 9457 errors, PII-scrubbed logs, Drizzle migrations |
| [`apps/ai-service`](apps/ai-service) | FastAPI AI service: synthetic data generator, log scrubber, model benchmark |
| [`packages/ui`](packages/ui) | Design system: Direction A tokens, components, Storybook, visual and accessibility tests |
| [`packages/i18n`](packages/i18n) | Arabic plurals (six categories), Gregorian and Hijri dates, Arabic text normalization |
| [`packages/contracts`](packages/contracts) | OpenAPI 3.1 contracts and generated types |
| [`infra/`](infra) | Local Docker stack, Keycloak realm, infrastructure-as-code placeholder |
| [`data/`](data) | Synthetic data only; reference-data notes |
| [`.github/workflows`](.github/workflows) | CI, CodeQL, benchmark and delivery pipelines |

## Run it locally

```bash
corepack enable && pnpm install
cp .env.example .env                 # local-only values; never commit .env
pnpm test && pnpm typecheck && pnpm build
pnpm --filter @makanna/web dev       # http://localhost:3000/ar/prototype
pnpm --filter @makanna/ui storybook  # http://localhost:6006
cd apps/ai-service && uv sync && uv run pytest
```

`pnpm stack:up` starts optional local services (PostgreSQL with pgvector, Valkey, Keycloak, MinIO, Mailpit, ClamAV).

## Repositories and rules

Development happens in a private working repository. A sanitized public copy is published from it for sharing progress; see the [repository policy](docs/governance/REPOSITORY_POLICY.md).

Contributors read [CLAUDE.md](CLAUDE.md) first. Branches: `main` (reviewed releases), `develop` (integration), `feature/*` through pull requests with green CI. Never commit secrets, credentials or real personal data; CI blocks them. Report security issues privately ([SECURITY.md](SECURITY.md)).
