# 12 · Implementation Roadmap

Status: v0.2, 10 Dec 2026. Milestone detail moved to doc 21. Dependency-aware plan for building MAKANNA incrementally with focused Claude Code sessions. It is aligned with the RFP's gated delivery (RFP §2, §9.1) but expressed as engineering milestones. Calendar weeks are indicative and follow the RFP's 37-week structure; actual pace depends on team and Client decisions.

## 1. Workstreams

| WS | Workstream | Scope | Main modules |
|---|---|---|---|
| WS00 | Discovery & gate artefacts | Threat model, data-flow/residency map, evaluation plan, analytics plan, taxonomy and model assessments, decision log | docs |
| WS01 | Foundation & dev environment | Monorepo, local stack, skeleton apps, contracts, migrations, CI, synthetic data | P01, all skeletons |
| WS02 | Design system & application shell | Tokens, fonts, RTL lint, components, Storybook, shell, i18n utils, clickable prototype, usability tests | F02, F01 |
| WS03 | Identity, access & tenancy | Keycloak realm, SMS OTP, TOTP, OIDC in web, guards, permission matrix, RLS, invitations | M01 |
| WS04 | Core domain & data | Audit, outbox, reference data, establishments, consents, candidates, CV upload, vacancies, classification, DSR, retention | M02–M05, M09, M12 |
| WS05 | AI service & evaluation | AI contract, gateway, masking, ingestion, extraction, embeddings, matcher, explanations, harness, registry, benchmark, monitoring | A01–A08 |
| WS06 | Matching, review & pipeline | Orchestration, rematch, review, overrides, shortlist publication, state machine, interviews, offers, joining, readiness, withdrawal propagation, skills gap | M06–M08, M13 |
| WS07 | Primary journeys (UI) | Seeker, employer, reviewer screens; E2E tests | F01 |
| WS08 | Dashboards & reporting | Indicator MVs, API, CSV, dashboards | M11 |
| WS09 | Administration & configuration | Admin console screens | F01 + M01–M12 |
| WS10 | Integrations & notifications | Ports, real SMS/email adapters, notifications, BI API | M10, M14 |
| WS11 | Security, quality & production readiness | AppSec baseline, PII log scrubbing, encryption, LLM security tests, load, IaC, CD, observability, backups, a11y audit, pen test, runbooks | P01 |

## 2. Milestones (superseded in detail by doc 21)

The detailed, dependency-aware plan is `21_IMPLEMENTATION_PLAN.md` (Phase 3, 10 Dec 2026). It realigns milestones with all eight RFP delivery phases, moves staging into MS-2 (the RFP requires journeys in staging by week 11 and Gate 2 cost measurement in staging), adds decision deadlines per module, three simulated and automated UX validation rounds (doc 22), go-live and the 90-day warranty. The milestone summary:

| Milestone | Weeks | Exit |
|---|---|---|
| MS-0 Foundation and development environment | 1–3 | Repo boots, CI green, Direction A tokens |
| MS-1 Discovery, decisions and Gate 1 evidence | 1–5 | Scope approved (wk 3), Gate 1 (wk 5) |
| MS-2 Platform core and staging | 4–9 | Secure core in staging |
| MS-3 AI pipeline v0 | 4–10 | AI service evaluated on dev set |
| MS-4 Working prototype | 9–13 | Gate 2 (wk 13) |
| MS-5 Refinement and MVP planning | 14–15 | Release plan approved |
| MS-6 Increment 1: privacy, data rights, administration | 16–21 | Increment accepted |
| MS-7 Increment 2: reporting, AI operations, real messaging | 22–26 | Increment accepted |
| MS-8 Increment 3: P1, English completeness, notifications | 27–31 | Increment accepted |
| MS-9 Testing, security and acceptance | 32–35 | Automated acceptance passed, pen-test retest clean |
| MS-10 Production go-live and handover | 36–37 | Gate 3 (wk 37) |
| MS-11 Hypercare and 90-day warranty | 38–50 | Warranty closed |

Task-to-milestone assignment: doc 13 §5. Critical path: doc 21 §7.

## 5. Global Definition of Done (every task)

1. Code follows CLAUDE.md conventions; module boundaries respected (dependency-cruiser green).
2. Types strict; no `any` without justification; Python typed (mypy strict on new code).
3. Tests: unit for domain logic; integration for persistence/API; contract tests for API changes; permission-matrix row for each new endpoint; cross-tenant negative test for each new tenant table.
4. OpenAPI updated and generated clients rebuilt.
5. Audit events emitted for every state change / admin action introduced (BR-08).
6. No PII in logs (scrubber test passes).
7. UI: five screen states, ar + en strings via i18n (no raw text), RTL verified, keyboard and screen-reader basics, AUI copy checklist.
8. Migrations reversible (expand/contract) and reviewed.
9. Docs: module README updated; ADR added if a decision was made; `docs/14_PROJECT_STATUS.md` and task status updated.
10. CI green; reviewed (peer or explicit human approval).

## 6. Testing strategy (summary)

| Level | Tooling | Gate |
|---|---|---|
| Unit | Vitest (TS), pytest (Python) | ≥ 70 % core logic (N10); 100 % state machines |
| Integration | Testcontainers (Postgres+pgvector, Valkey, Keycloak, MinIO) | Every module |
| Contract | OpenAPI schema validation (Schemathesis for AI API, Dredd/Prism for core) | API changes |
| Security | Permission matrix, cross-tenant, OTP rules, masking set, LLM injection corpus, SAST, deps, container scans | Every PR |
| AI quality | Evaluation harness (dev set in CI; frozen test by Client at gates) | Model/prompt/config change |
| E2E | Playwright (ar + en, mobile + desktop viewports) | Main + release |
| Accessibility | axe in Storybook & Playwright; manual Arabic SR audit | Release |
| Performance | k6 (N1), matching latency bench (AI-16), CV extraction SLA (C2.4) | Pre-release |
| Reconciliation | Indicator vs direct event SQL | Reporting changes |

## 7. Risks and blockers (delivery view)

| Risk / blocker | Affects | Mitigation |
|---|---|---|
| Client decisions pending (OD-01…OD-26) | MS-1 … MS-7 | Resolve before the affected module (doc 16 §3, doc 21 §4); otherwise build all options as configuration with none enabled; track in decision log |
| Taxonomy not programmatically available | T-04-03, T-05-05 | Sample taxonomy for dev; importer is format-agnostic; ESCO Arabic as support |
| Model hosting / GPU access | T-05-12, MS-3 quality | Stub + small local models for dev; benchmark early |
| Cloud provider not chosen | T-11-06 … T-11-09 | Provider-neutral containers; local and generic IaC modules first |
| SMS sender ID lead time | T-10-02 | Console/email adapters until registered; start registration wk 3 (Client) |
| DPIA approval timing | Real-data operation only (outside this stage) | Synthetic data throughout; environment guard |
| Reviewer bottleneck in pilot | Adoption | Queue SLA, bulk actions, keyboard workflow, assignment by job family |
| Arabic quality below threshold at Gate 2 | Whole programme | Error analysis by job family; fallback approaches; right to stop |
