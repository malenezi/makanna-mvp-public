# 06 · Architecture Decision Records

All ADRs below are **Proposed** (status changes to *Accepted* only with a recorded Client decision at Gate 1 or later). Format: Context · Options · Decision · Rationale · Consequences · Open risks. New ADRs append with the next number; superseded ADRs stay with status *Superseded by ADR-xxx*.

| ADR | Title | Status | Linked |
|---|---|---|---|
| 001 | Modular monolith plus one AI service | Proposed | RFP §4.1 |
| 002 | Monorepo with pnpm workspaces, Turborepo and uv | Proposed | N13 |
| 003 | One Next.js app hosting four experiences | Proposed | RFP §4.3 |
| 004 | Keycloak for identity with SMS OTP and admin TOTP | Proposed | C1 |
| 005 | Tenant isolation by PostgreSQL RLS plus API guard | Proposed | C1.5 |
| 006 | PostgreSQL + pgvector; Drizzle ORM with SQL migrations | Proposed | RFP §4.8 |
| 007 | Transactional outbox; BullMQ in core, Python job queue in AI | Proposed | RFP §4.3 |
| 008 | Hash-chained audit log in a separate append-only schema | Proposed | C7.4 |
| 009 | Adopt the RFP eight-status pipeline | Proposed | CF-01, OD-03 |
| 010 | Reviewer as assignable, vacancy-scoped permission | Proposed | CF-03, OD-01 |
| 011 | Model hosting behind a gateway; Option A or B decided at Gate 1 | Proposed | RFP §4.9, OD-05 |
| 012 | Deterministic composite scorer; template-first explanations | Proposed | BR-03, AI-05 |
| 013 | Internationalization with next-intl, Arabic default, SSR direction | Proposed | C10, N12 |
| 014 | Reporting from event tables via materialized views | Proposed | C6 |
| 015 | Object storage with presigned URLs and pre-processing malware scan | Proposed | C2.3 |
| 016 | Containers on managed service; OpenTofu; no Kubernetes initially | Proposed | RFP §4.1, §4.7 |
| 017 | Shortlist display cap as configuration; P@5 stays the metric | Proposed | CF-05, OD-02 |
| 018 | Seeker vacancy browsing disabled behind a feature flag | Proposed | CF-08, OD-10 |
| 019 | Design system on Tailwind CSS (logical utilities) + Radix primitives | Proposed | B1 |
| 020 | PII masking as rules + NER with a gateway verifier | Proposed | C4.7 |
| 021 | Contract-first OpenAPI with generated clients and permission-matrix tests | Proposed | C1.4, X1 |

---

## ADR-001 · Modular monolith plus one AI service
- **Context.** RFP §4.1 mandates "one modular monolith with strict module boundaries, plus one AI service"; TR §154 concurs (small team, untested scope). AI ecosystem is Python; business logic benefits from TypeScript end-to-end with the frontend.
- **Options.** (a) Modular monolith (NestJS) + Python AI service; (b) microservices; (c) single Python monolith (Django) including AI.
- **Decision.** (a).
- **Rationale.** Matches the Client baseline; keeps one deployable for business logic; isolates GPU/ML dependencies and scaling in the AI service; shared TypeScript types with the web app.
- **Consequences.** Two runtimes to operate; internal contract between Core and AI must be versioned; module boundaries enforced by tooling, not by network.
- **Open risks.** Team must hold both TypeScript and Python skills.

## ADR-002 · Monorepo with pnpm workspaces, Turborepo and uv
- **Context.** Contracts, UI, i18n shared across apps; Client must rebuild from its repo (OBJ-6).
- **Options.** Monorepo (pnpm + Turborepo; uv for Python) · polyrepo · Nx.
- **Decision.** Monorepo per doc 04 §15; pnpm workspaces + Turborepo (MIT) for TS; `uv` for Python.
- **Rationale.** Atomic changes across contract + server + client; simple CI caching; permissive licences.
- **Consequences.** CI must scope jobs by changed paths.
- **Open risks.** None significant.

## ADR-003 · One Next.js app hosting four experiences
- **Context.** RFP Fig. 2 shows four web apps (seeker, employer, reviewer, admin); RFP §4.3 lists "Web applications (4)" with shared design-system components.
- **Options.** (a) One Next.js app with four route groups and role-based middleware; (b) four separate Next.js apps; (c) two apps (public-facing seeker/employer, internal reviewer/admin).
- **Decision.** (a), with the admin experience served under a distinct host (`admin.<domain>`) via middleware so that WAF/IP rules and stricter session (15 min) can be applied. Revisit (c) if security review requires network isolation for admin.
- **Rationale.** One design system, one i18n setup, one auth integration; four *experiences* still satisfy the RFP's four applications functionally. Less duplication for a small team.
- **Consequences.** Bundle splitting per route group is required; role checks in middleware **and** server (never client only).
- **Open risks.** Client may read "4 apps" literally — confirm at Gate 1.

## ADR-004 · Keycloak for identity with SMS OTP and admin TOTP
- **Context.** C1 requires SMS OTP with precise rules, email fallback, admin TOTP, OIDC, token rotation, in-Kingdom and exportable.
- **Options.** Keycloak (Apache-2.0) · managed IdP (residency unclear) · custom auth.
- **Decision.** Keycloak with a custom authenticator for phone OTP that calls an SMS provider adapter; built-in OTP (TOTP) required for `admin` role; brute-force detection and session policies per client.
- **Rationale.** RFP baseline; open standard; exportable realm config in repo.
- **Consequences.** Java SPI for the SMS authenticator (small); realm config as code; theme for Arabic login pages (or headless flow with custom UI calling Keycloak — decide in T-AUTH tasks).
- **Open risks.** Arabic RTL theming of Keycloak pages; alternatively implement OTP UI in `web` using Keycloak's direct grant is discouraged — keep standard browser flow with a custom Arabic theme.

## ADR-005 · Tenant isolation by PostgreSQL RLS plus API guard
- **Context.** C1.5 requires DB-level and API-level isolation with negative tests.
- **Decision.** Every tenant table carries `establishment_id`; RLS policies use `current_setting('app.establishment_id')` and `app.role`; the API opens a transaction per request and runs `SET LOCAL` for user, role, establishment, and assignment scope; app connects with a non-owner role (RLS cannot be bypassed); reviewer/admin policies are explicit.
- **Rationale.** Defence in depth; prevents a missed `WHERE` clause from leaking data.
- **Consequences.** Connection pooling must be transaction-mode safe (`SET LOCAL` only); background workers set context explicitly; migrations run as owner.
- **Open risks.** Performance of complex policies on reporting views — mitigated by reporting MVs with their own policies.

## ADR-006 · PostgreSQL + pgvector; Drizzle ORM with SQL migrations
- **Context.** RFP baseline PostgreSQL 16+ with pgvector and RLS. ORM must not fight RLS or raw SQL.
- **Options.** Prisma · TypeORM · Drizzle · Kysely.
- **Decision.** Drizzle ORM (Apache-2.0) with versioned SQL migrations (drizzle-kit generate, reviewed SQL committed); raw SQL for RLS policies, triggers, MVs.
- **Rationale.** Typed SQL-near queries, transaction control for `SET LOCAL`, pgvector support, no runtime engine binary.
- **Consequences.** Team must write explicit SQL for advanced features (desired).
- **Open risks.** Ecosystem younger than Prisma/TypeORM.

## ADR-007 · Transactional outbox; BullMQ in core; Python job queue in AI
- **Context.** RFP §4.3 requires transactional outbox and idempotent queue-based match jobs.
- **Decision.** Core writes domain events to `outbox` in the business transaction; relay publishes to BullMQ (Valkey) queues; AI jobs dispatched via HTTP `POST /jobs/*` with idempotency key; AI service queues work internally (e.g. `arq`, MIT) on Valkey and calls back to Core; Core reconciles stuck jobs by polling.
- **Rationale.** Exactly-once effects via idempotency keys; language-neutral boundary (HTTP) between TS and Python.
- **Consequences.** Need job state table on both sides and reconciliation job.
- **Open risks.** Callback security (signed service tokens, network policy).

## ADR-008 · Hash-chained audit log in a separate append-only schema
- **Context.** C7.4: append-only, tamper-evident, nobody can alter or delete, including admins.
- **Decision.** `audit.audit_event` with `prev_hash`/`hash` (SHA-256 over canonical JSON); single writer role with INSERT only; trigger rejects UPDATE/DELETE; serialized chain append via advisory lock (or per-partition chains merged by daily head); daily verification and anchoring of head hash to object-locked storage; DBA break-glass procedures documented and themselves audited at infra level.
- **Rationale.** Simple, verifiable, no extra product.
- **Consequences.** Write throughput bounded by serialization — adequate for planning volumes.
- **Open risks.** Superuser at DB level can still tamper; anchoring makes it detectable, not impossible.

## ADR-009 · Adopt the RFP eight-status pipeline
- **Context.** CF-01: RFP and TR status sets differ.
- **Decision.** Implement RFP statuses (`matched`, `approved_shared`, `interview_scheduled`, `interviewed`, `offer_issued`, `offer_accepted`, `joined`, `closed`) with reason codes absorbing TR nuances; transitions and permissions as data so that A1 changes are configuration.
- **Rationale.** RFP is contractual; reason codes preserve TR's analytical needs (did not join, declined).
- **Consequences.** If seeker self-application is enabled later (OD-10), add `draft`/`submitted` before `matched` via migration.
- **Open risks.** A1 may alter statuses; the data-driven table limits rework.

## ADR-010 · Reviewer as assignable, vacancy-scoped permission
- **Context.** CF-03: RFP says Client-side specialist; TR ق8 says assignable to platform or establishment specialist (decision قر-25 pending legal opinion).
- **Decision.** `reviewer` role + `review_assignment` rows (vacancy or job family scope). Reviewers can belong to the platform (no establishment) or, if enabled by config, to an establishment — but an establishment reviewer may never review vacancies of another establishment, and employer screens never include review actions.
- **Rationale.** Supports both operating models without redesign; default matches RFP.
- **Consequences.** RLS policies must consider assignment scope.
- **Open risks.** Accountability split (TR §30) must be written in the pilot agreement.

## ADR-011 · Model hosting behind a gateway; Option A or B at Gate 1
- **Context.** RFP §4.9: Option A self-hosted (preferred) or B in-Kingdom managed priced as base; C (external, masked) only with written approval. Embeddings always in-Kingdom.
- **Decision.** All model calls via A07 with provider adapters; development uses a local open-weight Arabic-capable model/embedding model or deterministic stubs; benchmark candidates on the dev set during discovery; decide at Gate 1.
- **Rationale.** Keeps residency and replaceability; avoids lock-in before evidence.
- **Consequences.** Need GPU sizing if A.
- **Open risks.** Arabic quality of permissively licensed models; licence must allow commercial use.

## ADR-012 · Deterministic composite scorer; template-first explanations
- **Context.** BR-03 (LLM never ranks), AI-05 (no reason cites absent skills), RFP §5.2 five components.
- **Decision.** Scorer is pure Python over stored features and versioned weights; reasons are generated as codes from components then rendered by bilingual templates; optional LLM rephrasing must pass a grounding validator, otherwise the template text is used.
- **Rationale.** Reproducibility and auditability; explanations available even with LLM outage.
- **Consequences.** Reason texts are less varied — acceptable.
- **Open risks.** Readability tested in usability study (UX-03).

## ADR-013 · next-intl, Arabic default, SSR direction
- **Context.** Arabic primary, English secondary (C10), Hijri display option (N12), AUI SSR rule (no client-side direction flip).
- **Decision.** `next-intl` (MIT) with ICU messages; locale prefix `/ar` default, `/en`; `<html lang dir>` set in root layout on the server; `ar` catalogue is the type source (`satisfies` check for `en`); dates via `Intl.DateTimeFormat` with `ar-SA-u-ca-gregory` default and `islamic-umalqura` when Hijri display is on; numerals Latin digits by default (OD in doc 10 §6).
- **Rationale.** First-byte direction, compile-time completeness, standard plural rules.
- **Consequences.** All strings externalized from day one, even before English is delivered.

## ADR-014 · Reporting from event tables via materialized views
- **Context.** C6: refresh ≤ 15 min; reconcile 100 % with events; RFP §4.5 dashboards read from events.
- **Decision.** `reporting` schema MVs over immutable event tables, `REFRESH MATERIALIZED VIEW CONCURRENTLY` every 10 min by scheduler; freshness timestamp table; reconciliation test suite.
- **Consequences.** No separate warehouse in MVP.

## ADR-015 · Object storage with presigned URLs and pre-processing malware scan
- **Decision.** Browser uploads directly to a quarantine bucket via short-lived presigned PUT (size/type constrained); AI ingestion scans with ClamAV before any parsing; clean files move to the encrypted CV bucket; infected files are quarantined and the seeker is told plainly.
- **Consequences.** Upload status is asynchronous; UI shows staged progress.

## ADR-016 · Containers on a managed service; OpenTofu; no Kubernetes initially
- **Context.** RFP: no K8s unless measured need; CST-licensed in-Kingdom provider not chosen; TR prefers OpenTofu over Terraform for licence reasons.
- **Decision.** OCI images; deploy to the provider's managed container service (or VMs with Docker + systemd if none); OpenTofu modules abstracted by provider.
- **Open risks.** Provider capability unknown until selection (AS-03).

## ADR-017 · Shortlist display cap as configuration; P@5 stays the metric
- **Decision.** `display_cap_employer` (default 4) and `display_cap_reviewer` (default: all results with pagination) in admin config; evaluation reports P@5, NDCG@10 and P@display_cap.

## ADR-018 · Seeker vacancy browsing disabled behind a feature flag
- **Decision.** Seekers see vacancies only via approved nominations. A disabled flag `seeker_vacancy_discovery` reserves the route and API surface; enabling it requires OD-10 and adds `draft/submitted` statuses (ADR-009).

## ADR-019 · Design system on Tailwind CSS + Radix primitives
- **Context.** Need RTL-native, accessible components, owned code (UX-04), permissive licences.
- **Options.** MUI (RTL via emotion plugin) · Ant Design · Tailwind + Radix (shadcn-style owned components) · Mantine.
- **Decision.** Tailwind CSS v4 with logical utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`), lint rule banning physical direction utilities; Radix UI primitives (MIT) for accessible behaviour; components live in `packages/ui` (owned code, no runtime dependency on a third-party theme).
- **Rationale.** Full control over Arabic typography and RTL; Client owns the code.
- **Consequences.** More component work up front than adopting a full kit.

## ADR-020 · PII masking as rules + NER with a gateway verifier
- **Decision.** A02 combines deterministic detectors (Saudi phone formats, emails, national/iqama ID patterns, URLs, dates) with an Arabic/English NER model for names and locations (self-hosted); A07 re-runs a verifier and blocks the call on any hit; masked placeholders are typed (`[PERSON_1]`).
- **Open risks.** Arabic name recall; measured on an independent test set (must reach 100 % pass for model-bound requests per RFP §5.4).

## ADR-021 · Contract-first OpenAPI with generated clients and permission-matrix tests
- **Decision.** OpenAPI 3.1 specs in `packages/contracts` are the source; NestJS DTO validation and the web client are generated; each operation declares `x-permission`; CI generates (operation × role) tests from the permission matrix and fails on any missing row (C1.4).
