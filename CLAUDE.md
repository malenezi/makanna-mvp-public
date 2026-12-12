# CLAUDE.md — MAKANNA (مَكَنّا)

Read this file completely before any work. Then read the docs it points to for the task at hand.

## 1. What MAKANNA is

A **private**, Arabic-first, skills-based recruitment platform. It connects activated establishments with job seekers through **explainable hybrid matching** that a **human reviewer approves** before any shortlist reaches an employer, and it traces every candidate from vacancy to **confirmed joining**. Client: a prospective implementation partner (name withheld in this public copy). Responsive web app (no native apps), in-Kingdom hosting, invitation-only pilot.

It is **not** a job board, ATS, HR suite, LMS, or automated decision-maker. Never state or imply government endorsement, partnership or integration. Approved positioning: «منصة سعودية خاصة ذات نطاق وطني».

## 2. Non-negotiable product rules (tests must prove them)

- **BR-01** No candidate data reaches an employer before a reviewer approves that candidate for that vacancy.
- **BR-02** The system never rejects automatically. Scores only order the reviewer queue.
- **BR-03** Rank = deterministic composite score. LLMs extract and phrase; they never rank.
- **BR-04** Reviewer overrides survive re-matching and model updates.
- **BR-05** No CV is parsed, embedded or matched before consent for that purpose.
- **BR-06** Only activated establishments publish; only employer-confirmed skills are matched.
- **BR-07** Eligibility rules are visible, logged filters, never hidden features.
- **BR-08** Every state change, approval, override, consent event and admin action is audited (user, role, time, model version).
- No text reaches a model unmasked; every model call goes through the model gateway; everything stays in-Kingdom.
- Protected attributes (gender, age, nationality, marital status…) are never features.
- Every recommendation shows: «هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة.»
- No real personal data outside production; development uses `data/synthetic` only.

## 3. Sources of truth (precedence order)

1. RFP: `MAKANNA_MVP_RFP_EN_v2.docx` (MKN-RFP-2026-01 v2.0) — contractual scope.
2. Technical & product reference: `01_التصميم_التقني_والمنتج.md` v3.0 — detailed logic.
3. Supplied logo — brand.
4. `arabic-ui` skill (JKc66/arabic-ui) — Arabic UX/RTL standard.

Never invent business rules. If sources conflict or are silent, check `docs/01_PRODUCT_CONTEXT.md` §11–§12 (OD-xx, CF-xx); if not covered, stop and ask.

## 4. Blueprint map

| Need | Read |
|---|---|
| Scope, roles, conflicts, open decisions | `docs/01_PRODUCT_CONTEXT.md` |
| Requirement → module/screen/API/entity | `docs/02_REQUIREMENTS_TRACEABILITY.md` |
| Terms (ar/en/code) | `docs/03_PRODUCT_GLOSSARY.md` |
| Architecture, APIs, data model, diagrams | `docs/04_SYSTEM_ARCHITECTURE.md` |
| Modules and boundaries | `docs/05_MODULE_CATALOG.md` |
| Documentation index (every document, with state) | `docs/README.md` |
| Decisions | `docs/06_ARCHITECTURE_DECISIONS.md`, `docs/governance/DECISION_LOG.md`, `docs/governance/GATE1_DECISION_REGISTER.md` |
| Repository roles, public copy, sync policy | `docs/governance/REPOSITORY_POLICY.md` |
| Personas, journeys, IA | `docs/07`, `docs/08`, `docs/09` |
| Design system, Arabic/RTL rules, microcopy | `docs/10_DESIGN_SYSTEM.md` |
| Screens | `docs/11_SCREEN_CATALOG.md` |
| Roadmap, DoD, testing strategy | `docs/12_IMPLEMENTATION_ROADMAP.md` |
| Tasks | `docs/13_IMPLEMENTATION_TASK_REGISTER.md` |
| Current status | `docs/14_PROJECT_STATUS.md` |
| Strategy alignment (docs 00/02/03/04) | `docs/15_STRATEGIC_ALIGNMENT.md` |
| Open decisions: UX impact and provisional assumptions | `docs/16_OPEN_DECISIONS_UX_IMPACT.md` |
| Experience strategy, service blueprint, explanation system | `docs/17_EXPERIENCE_STRATEGY.md` |
| Pipeline lifecycle, transitions, reason codes | `docs/18_PIPELINE_LIFECYCLE_VALIDATION.md` |
| Reviewer operating models and permission matrix | `docs/19_REVIEWER_OPERATING_MODELS.md` |
| Visual direction (Direction A approved) | `docs/20_VISUAL_DIRECTION.md` |
| Implementation plan, milestones, decision calendar, environments | `docs/21_IMPLEMENTATION_PLAN.md` |
| UX validation plan (simulated, automated) | `docs/22_USABILITY_TESTING_PLAN.md` |
| Cloud recommendation (selection deferred until contracting) | `docs/23_CLOUD_RECOMMENDATION.md` |
| AI evaluation, benchmark plan and report | `docs/ai/` |
| Evidence packs | `docs/evidence/MS-n/` |

## 5. Architecture overview

Modular monolith + one AI service (ADR-001), monorepo (ADR-002):

```
apps/web          Next.js (TS) — one app, four experiences: (seeker) (employer) (reviewer) (admin) + (public) (auth)
apps/core-api     NestJS modular monolith — modules M01–M14, REST /v1, OpenAPI-first
apps/ai-service   Python FastAPI + workers — A01 ingestion · A02 masking · A03 extraction · A04 embeddings · A05 matcher · A06 explanations · A07 model gateway · A08 evaluation
packages/contracts OpenAPI specs, generated clients, permission matrix, zod schemas, error codes
packages/ui       Design system (CSS custom properties and logical properties; Tailwind + Radix per ADR-019, amendment proposed for Gate 1), Storybook
packages/i18n     ar (schema source) / en catalogues, plural & date helpers
infra/            docker (local), keycloak (realm + SMS OTP SPI), tofu (IaC)
data/synthetic    Synthetic generators — the only data allowed outside production
```

Core modules: M01 identity-access · M02 establishments · M03 candidates · M04 vacancies · M05 reference-data · M06 matching · M07 review · M08 pipeline · M09 privacy · M10 notifications · M11 reporting · M12 audit · M13 skills-gap (P1) · M14 integration-ports.

Data: PostgreSQL 16 + pgvector (schemas `core`, `ref`, `audit`, `reporting`, `outbox`), RLS for tenant isolation; Valkey (queues/cache); S3-compatible object storage; Keycloak (OIDC, SMS OTP, admin TOTP).

Pipeline (8 statuses, ADR-009): `matched → approved_shared → interview_scheduled → interviewed → offer_issued → offer_accepted → joined`; `closed` from any open status with reason code.

## 6. Technology stack

TypeScript (strict) · Next.js App Router · next-intl · Tailwind CSS v4 · Radix UI · Lucide · NestJS · Drizzle ORM · BullMQ · Python 3.12 · uv · FastAPI · pgvector · Keycloak · Valkey · MinIO (dev) · ClamAV · OpenTelemetry · OpenTofu · Vitest · pytest · Playwright · Testcontainers · k6. Licences: MIT/Apache-2.0/BSD/ISC/OFL/PostgreSQL only inside the product; AGPL/SSPL/BSL need prior approval.

## 7. Coding conventions

- Module layout: `domain/` (framework-free) · `application/` (commands/queries, transactions, outbox, audit) · `infrastructure/` (repositories, adapters) · `api/` (controllers). Import other modules only through their `index.ts`. Never query another module's tables.
- Contract-first: change OpenAPI in `packages/contracts`, regenerate, then implement. Every operation declares `x-permission` and gets a permission-matrix row.
- Every tenant table has `establishment_id` and an RLS policy plus a cross-tenant negative test.
- Commands that create or transition accept `Idempotency-Key`. Errors are RFC 9457 with stable `code`.
- State machines (vacancy lifecycle, pipeline) are data-driven and 100 % unit-tested.
- Logs are structured JSON, never contain PII or CV text.
- Python: ruff + mypy (strict on new code); pure functions for scoring; no network calls outside the gateway/ports.
- Migrations: reviewed SQL, expand/contract, reversible.
- Commits: Conventional Commits; one task per branch/PR named `T-xx-yy-short-name`.

## 8. Arabic and RTL requirements

- Server renders `<html lang="ar" dir="rtl">` (or `en`/`ltr`) on first byte; never switch direction on the client.
- CSS logical properties only (`ms/me/ps/pe/start/end`); physical-direction utilities fail lint.
- No hard-coded UI text; `ar` catalogue is the schema; `en` must satisfy it.
- Buttons = verbal noun (حفظ، نشر الوظيفة); hints = imperative (أدخل، اختر); success = internal passive (حُفظت التغييرات) — never «تم + مصدر»; errors = «تعذّر…»; attached pronouns, not «الخاص بك»; Arabic punctuation ، ؛ ؟.
- Counts via `formatArabicPlural()` (6 categories, dual case); never `count + noun`.
- Isolate numbers, ranges, versions, phone numbers, IDs, CV spans with `<bdi>` / `dir="ltr"`. LTR inputs for phone, email, OTP, numbers.
- Dates: Gregorian default, Hijri option, `Asia/Riyadh`; Latin digits by default (OD-20).
- Mirror directional icons only.
- Every screen: loading, empty, error, success, permission-denied states.

## 9. Security and privacy principles

Least privilege; roles granted never self-selected; admin TOTP; idle timeouts 30 min / 15 min admin; consent per purpose with versioned texts; withdrawal effective ≤ 24 h; DSRs tracked to closure with deletion across all stores; append-only hash-chained audit; column encryption for identifiers; secrets in KMS; OWASP ASVS L2 and OWASP LLM Top 10; data minimization in employer views; 404 (not 403) for records a user may not know exist.

## 10. Testing expectations

Write tests first for acceptance criteria. Required per change: unit (domain), integration (Testcontainers), contract, permission-matrix row, cross-tenant test (tenant tables), audit assertion (state changes), UI states + RTL + a11y (screens), AI harness re-run (model/prompt/config changes). Coverage ≥ 70 % core logic; 100 % state machines. Full DoD: `docs/12_IMPLEMENTATION_ROADMAP.md` §5.

## 11. Current project status

Blueprint (docs 01–14) and Phase 2 experience design (docs 15–20) are the working baseline; Direction A is approved; the implementation plan (docs 21–22) is the approved execution baseline; MS-0 is approved as the working foundation, **MS-1 is authorized** (open pending Client scope approval and Gate 1), and **MS-2 and MS-3 are authorized** (11 Dec 2026, D-12) under the conditions in `docs/evidence/MS-2/execution-plan.md`. Work only on tasks in an authorized milestone (doc 21, doc 13 §5). Rules from 10 Dec 2026: synthetic data only, never real personal or employment data; no dependency on external human participants; repository is `malenezi/makanna-mvp` (private, Prof. Mamdouh's personal GitHub account, approved 10 Dec 2026; organizational transfer can be arranged later if required); never commit secrets, credentials or sensitive information; branches: protected `main`, `develop`, `feature/*`; cloud selection deferred until the implementing company is contracted (no provider selected; open no account, provision nothing; keep everything cloud-portable, doc 23 §12); branch protection pending (GitHub Pro), so never force-push and change `main`/`develop` only through pull requests with green CI (Claude may merge its own feature PRs into `develop` once CI is green; `main` changes only through a `develop`→`main` PR that Prof. Mamdouh reviews); never mark a partial task done; keep OD-25/OD-26 unimplemented; reviewer model stays configurable until the legal opinion. Close each milestone with an evidence pack in `docs/evidence/MS-n/`. Never hard-code an open decision: read doc 16 for the provisional value and build it as configuration. The code lives in that repository; this blueprint is mirrored in its `docs/`. See `docs/14_PROJECT_STATUS.md`.

## 12. How to pick and execute the next task

1. Open `docs/14_PROJECT_STATUS.md` → "Next recommended task".
2. In `docs/13_IMPLEMENTATION_TASK_REGISTER.md`, confirm it is **Ready** (all dependencies Completed, no blocking OD). If not, choose the lowest-numbered Ready task on the critical path (`docs/21_IMPLEMENTATION_PLAN.md` §7).
3. Read the referenced requirements (doc 02), module (doc 05), screens (doc 11) and ADRs.
4. Set status **In Progress**; implement only that task; meet the DoD.
5. Set status **In Review** with evidence; a human marks **Completed**. Update `docs/14_PROJECT_STATUS.md` in the same change.
6. If a decision is needed, use the documented default when one exists and note it; otherwise stop and ask. Never fabricate approvals.
