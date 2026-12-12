# 13 · Implementation Task Register

Status: Draft v0.1. Statuses: **Not Started · Ready · In Progress · Blocked · In Review · Completed**. A task is *Ready* when all dependencies are *Completed* and no open decision blocks it. Priority: **P0** (MVP acceptance), **P1** (deferrable), plus **G1/G2/G3** marks tasks that produce gate evidence. Requirement IDs refer to doc 02; screen IDs to doc 11.

**Update rule.** When a task changes status, update this file and `docs/14_PROJECT_STATUS.md` in the same commit. Never mark *Completed* without the acceptance evidence (test names, CI run, or document link) in the "Evidence" note under §3.

## 1. How to execute a task with Claude Code

Prompt template (one task per session):

```
Read CLAUDE.md, then docs/13_IMPLEMENTATION_TASK_REGISTER.md row <TASK-ID>,
and the doc sections it references. Implement only <TASK-ID>.
Respect module boundaries and the global Definition of Done (docs/12 §5).
Write tests first for the acceptance criteria. Update OpenAPI, module README,
the task status, and docs/14_PROJECT_STATUS.md. Stop and ask if an open
decision (OD-xx) blocks a choice; otherwise use the documented default.
```

## 2. Register

### WS00 · Discovery & gate artefacts

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-00-01 | Create `docs/decision-log.md`; record Client answers to OD-01…OD-26 (gates in doc 16) and ADR acceptance | P0 G1 | — | all OD | — | Decision log | Every OD has owner, due date, status; accepted ADRs flipped | Completed |
| T-00-02 | Threat model (STRIDE per container + OWASP LLM Top 10) | P0 G1 | — | SEC-03, AI-12 | — | `docs/security/threat-model.md` | Covers all containers & trust boundaries in doc 04 §3; each threat has mitigation + task link | In Review |
| T-00-03 | Data-flow and residency map | P0 G1 | — | N7, RFP §4.9 | — | `docs/security/data-flow-residency.md` (Mermaid) | Every personal-data flow, store, and model call shown with location; no out-of-Kingdom path | In Review |
| T-00-04 | AI evaluation plan and grading rubric for the synthetic reference dataset (CF-13): composition, grading rules, AI-assisted grading with technical-partner spot checks, frozen-set procedure | P0 G1 | — | AI-10, AI-17, AI-18 | — | `docs/ai/evaluation-plan.md`, `docs/ai/annotation-guidelines.md` | Dataset composition ≥ 40 vacancies × 20 profiles × ≥ 5 families; 0–3 scale; κ ≥ 0.6 procedure; split & freeze protocol; metric formulas | In Review |
| T-00-05 | Analytics event plan without personal data | P0 G1 | — | UX-06 | all | `docs/product/analytics-events.md` | Event list per journey with properties; PII review checklist | In Review |
| T-00-06 | Model benchmark plan for hosting Options A/B | P0 G1 | — | RFP §4.9, AI-02, AI-04 | — | `docs/ai/model-benchmark-plan.md` | Candidate models with licences; metrics; hardware sizing method; cost model | In Review |
| T-00-07 | Taxonomy assessment (occupations, skills; ESCO Arabic support) | P0 G1 | — | A2, TR-04 | — | `docs/product/taxonomy-assessment.md` | Availability, licence, format, mapping effort per source; recommendation for OD-06 | In Review |
| T-00-08 | Privacy compliance technical pack: record of processing activities, DPIA technical input, breach-response procedure, consent texts draft | P0 G1 | T-00-03 | SEC-01, C7.1 | SK-01, SH-08 | `docs/privacy/` | Each processing activity mapped to purpose, legal basis placeholder, retention placeholder (OD-08), store | In Review |
| T-00-09 | Requirements specification and user stories with acceptance criteria per journey; MVP definition (scope document, RFP phase 1) | P0 G1 | — | all C*, BR-01…BR-08 | all | `docs/requirements/` | Client approves scope document (week 3); every story traces to a requirement and screen | In Review (Client approval of scope pending) |
| T-00-10 | Decision-resolution pack: options and implications for the Gate D decisions (doc 16 §3.1); legal opinion requirement and questions (doc 19 §9, non-blocking); proposed employer roles (doc 19 §10); cloud recommendation (doc 23); calendar (doc 21 §4) | P0 G1 | T-00-01 | BR-01, C4.3, C4.4 | — | `docs/decisions/pack.md` | Each Gate D decision has options, implications, owner, needed-by week; legal questions sent week 1 | In Review (legal questions not yet sent; Client/partner action) |
| T-00-11 | MVP refinement after Gate 2: updated architecture and ADRs, release plan for three increments, refreshed backlog and estimates (RFP phase 5) | P0 | T-07-20 | X11 | — | Release plan | Client approves release plan (week 15) | Not Started |

### WS01 · Foundation & dev environment

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-01-01 | Initialize monorepo in `malenezi/makanna-mvp` (private, personal account; transfer later if required): access model (least privilege), protected `main` and `develop` with `feature/*` branches (PR + required checks, no force-push), security scanning (Dependabot, secret scanning, CodeQL), CODEOWNERS, pnpm workspaces, Turborepo, TS strict, ESLint, Prettier, EditorConfig, commit hooks, `docs/` (blueprint) | P0 | — | N13, ADR-002 | — | Repo per doc 04 §15 | `pnpm install && pnpm lint && pnpm typecheck` pass on clean clone; structure matches doc 04 §15 | In Progress (branch protection pending, D-11) |
| T-01-02 | Local stack via Docker Compose: Postgres 16 + pgvector, Valkey, Keycloak, MinIO, Mailpit, ClamAV | P0 | T-01-01 | ADR-006, ADR-015 | — | `infra/docker/compose.yml`, `.env.example` | `pnpm stack:up` healthy; pgvector extension available; docs for Windows/WSL2 | Completed |
| T-01-03 | NestJS core-api skeleton: config, health, pino JSON logs, OTel, error filter (RFC 9457), module folder template | P0 | T-01-01 | N6, N13 | — | `apps/core-api` | `/health` 200; logs JSON with trace id; sample module passes lint boundaries | In Progress (OpenTelemetry, typed config) |
| T-01-04 | Python ai-service skeleton: uv, FastAPI, ruff, mypy, pytest, health, OTel | P0 | T-01-01 | N13 | — | `apps/ai-service` | `uv run pytest` passes; `/health` 200 | In Progress (OpenTelemetry) |
| T-01-05 | Next.js web skeleton: App Router, route groups `(public)(auth)(seeker)(employer)(reviewer)(admin)`, next-intl with `/ar` default, SSR `lang/dir` | P0 | T-01-01 | C10.2, N11, ADR-003, ADR-013 | SH-01 | `apps/web` | First HTML byte contains `<html lang="ar" dir="rtl">`; `/en` renders LTR; no client-side dir toggle | Completed |
| T-01-06 | `packages/contracts`: OpenAPI 3.1 scaffold (core, ai), codegen to TS client and Nest validation, error-code catalogue, `x-permission` extension | P0 | T-01-03 | X1, ADR-021 | — | Contracts package + generation scripts | Changing spec regenerates client; build fails on drift | In Progress (Nest validation codegen, error catalogue, x-permission) |
| T-01-07 | Drizzle migrations; schemas `core, ref, audit, reporting, outbox`; DB roles (`owner`, `app_rw`, `app_audit_writer`, `app_reporting`) | P0 | T-01-02, T-01-03 | ADR-005, ADR-006, ADR-008 | — | Migration framework | Fresh DB migrates; app role is not owner; RLS can be enabled per table | Completed |
| T-01-08 | CI pipeline (GitHub Actions): lint, typecheck, unit, integration (Testcontainers), Python checks, dependency-cruiser, secret scan, SBOM (CycloneDX), licence scan, synthetic-data fixture scan; CD skeleton (image build, signing, deploy job gated on approved environment) | P0 | T-01-03, T-01-04, T-01-05 | N8, N10, N14, SEC-03, X2, X4 | — | CI config | Pipeline fails on boundary violation, fake secret, disallowed licence (AGPL/SSPL/BSL) | In Progress (dependency review and code-scanning upload need GitHub paid features; CodeQL runs with SARIF artifacts) |
| T-01-09 | Synthetic data generator: Arabic, English, mixed CVs (DOCX/PDF incl. scanned-like), vacancies across ≥ 5 job families, establishments, persona fixtures, edge and adversarial cases; graded reference sets per rubric (CF-13); guarantees no real personal data (reserved phone ranges, invalid ID checksums) | P0 G2 | T-01-04 | AS-01, AI-18 | — | `data/synthetic/` generator + fixtures | Deterministic seed; no real personal data; covers all three CV variants | In Progress (CV documents, vacancies, establishments) |
| T-01-10 | Module template generator and README-per-module convention | P0 | T-01-03 | N13 | — | `pnpm gen:module` | Generated module has domain/application/infrastructure/api folders, README, test stubs | Completed |

### WS02 · Design system & application shell

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-02-01 | Design tokens (CSS vars, Tailwind theme, Figma variables JSON) from doc 10 | P0 G1 | T-01-05 | UX-01, UX-04 | — | `packages/ui/tokens` | All doc 10 §3–§6 tokens; contrast test asserts AA pairs | Completed |
| T-02-02 | Self-hosted IBM Plex Sans Arabic / Sans / Mono; type scale with ar/en line heights | P0 | T-02-01 | N1, N11 | — | Font assets + CSS | No external font requests; LCP impact measured | In Progress (IBM Plex Sans/Mono, full type scale) |
| T-02-03 | Lint rules: ban physical-direction utilities/properties; `no-raw-text` AST rule; `en satisfies ar` catalogue type check | P0 | T-01-05 | C10.2, N11 | — | ESLint/stylelint config | Violations fail CI | In Progress (no-raw-text rule) |
| T-02-04 | Primitives: Button, Link, TextField, OTP input, Select/Combobox (Arabic-normalized search), Checkbox, Radio, Switch | P0 G1 | T-02-01 | UX-01 | — | Components + stories | 7 states each; ar/en stories; axe clean | In Review (state matrix and n/a-by-design list in `docs/evidence/MS-1/component-states.md` await acceptance) |
| T-02-05 | Feedback: Toast, Banner, Inline alert, Dialog, Drawer (inline-end), Skeleton, Empty state, Error state | P0 G1 | T-02-04 | UX-02 | SH-07 | Components + stories | Focus management tests; reduced-motion respected | Completed |
| T-02-06 | Data display: Status badge mapping, Data table (RTL, responsive cards), Tabs, Filter chips, Status timeline, Stepper, Pagination | P0 G1 | T-02-04 | UX-01, N11 | — | Components + stories | Numeric columns LTR-isolated; directional icons mirror | Completed |
| T-02-07 | Domain components: Reason card, Score display, Version stamp, Disclaimer block, Readiness indicator, Classification card, Evidence chip, File upload | P0 G1 | T-02-06 | C4.2, C4.6, C4.8, C3.6, UX-03 | RV-02, EM-07, SK-05 | Components + stories | Disclaimer non-dismissible; reason card bidi-isolates spans | Completed |
| T-02-08 | Storybook (ar/en toolbar, RTL), a11y addon, visual regression | P0 | T-02-04 | UX-04, N11 | — | Storybook | Runs in CI; snapshots for ar & en | Completed |
| T-02-09 | App shell: header, inline-start side nav, seeker bottom tabs, account menu, language switch, breadcrumbs, SH-07 states | P0 G1 | T-02-05, T-01-05 | N11, UX-02 | SH-07 | Layouts per experience | Matches doc 09 §2; keyboard nav; mobile/desktop | Completed |
| T-02-10 | i18n utilities: `formatArabicPlural` (from AUI), date (Gregorian/Hijri, Asia/Riyadh), number, relative time, `<Bdi>`/`<Ltr>` helpers | P0 | T-01-05 | N12, C10.2 | — | `packages/i18n` | Unit tests for 6 plural categories incl. dual cases; Hijri rendering | In Progress (relative time, Bdi/Ltr components) |
| T-02-11 | Clickable prototype of seeker, employer and reviewer flows with mock data (coded in `apps/web` behind `/prototype`, or Figma) | P0 G1 | T-02-07, T-02-09 | B6, UX-05 | SK-01…SK-10, EM-01…EM-11, RV-01…RV-05 | Prototype | All J-SK-1/2, J-EM-1/2/3, J-RV-1 steps clickable; labelled «نموذج واجهات تفاعلي» | Completed |
| T-02-13 | Apply approved Direction A (doc 10 v0.2, doc 20) to tokens, components and Storybook themes; brand rules lint (no gradients outside allowed places) | P0 G1 | T-02-01 | UX-01 | — | `packages/ui` tokens | Token file matches doc 10 §16; contrast checks pass AA; Storybook shows ar/en | In Progress (brand-rules lint, Storybook theme) |
| T-02-12 | Validation round R1 (doc 22): AI-assisted rubric review of every prototype screen, simulated persona walkthroughs of core journeys in Arabic and English, automated a11y/RTL checks; findings report | P0 G1 | T-02-11 | UX-05 | — | `docs/ux/usability-report.md` | Every screen reviewed; persona runs logged; no open severity-1 finding; limitations stated (CF-12) | Completed |
| T-02-14 | Validation round R2 (doc 22): persona runs, role-based scenarios, E2E, adversarial set v1, a11y/RTL on the working build in staging | P0 G2 | T-07-20 | UX-05 | — | Round 2 report | E2E green; adversarial set has no severity-1 failure; a11y no critical violations; report with evidence | Not Started |
| T-02-15 | Validation round R3, summative (doc 22): full persona, scenario, adversarial, a11y/RTL and language-parity runs on the MVP in the UAT environment, synthetic data | P0 G3 | T-11-13 | UX-05 | — | Round 3 report | Targets in doc 22 §4 met or exceptions accepted by the Client | Not Started |

### WS03 · Identity, access & tenancy

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-03-01 | Keycloak realm as code: roles, clients (web, admin), session idle 30/15 min, brute-force, token rotation | P0 | T-01-02 | C1.3, C1.4, ADR-004 | — | `infra/keycloak/realm-makanna.json` | Realm imports on stack start; policies verified | In Review |
| T-03-02 | SMS OTP authenticator SPI (6 digits, ≤ 5 min, 5 attempts → 15 min lockout, resend ≥ 60 s) with SMS port (console adapter) and email fallback | P0 | T-03-01 | C1.1, C1.2 | SH-02, SH-03 | Keycloak extension | Time-travel tests for expiry, lockout, throttle; email fallback path | In Review |
| T-03-03 | Admin TOTP enforcement and enrolment flow | P0 | T-03-01 | C1.6 | SH-04 | Realm policy | Admin cannot obtain token without TOTP | In Review |
| T-03-04 | Arabic RTL Keycloak theme consistent with design system | P0 | T-03-02, T-02-04 | N11, UX-01 | SH-02, SH-03, SH-04 | Theme | AUI copy checklist; RTL; LTR inputs for phone/OTP | In Review |
| T-03-05 | Web OIDC (code + PKCE), session handling, idle watcher, role-based middleware routing | P0 | T-03-01, T-01-05 | C1.3, SEC-06 | SH-07 | Auth integration | Each role lands in its experience; others blocked server-side | In Review |
| T-03-06 | Core auth: JWT validation, `RequestContext`, `@Permission` guard, permission matrix data | P0 | T-03-01, T-01-06 | C1.4 | — | M01 guard | Unauthorized → 401/403/404 per policy | In Review |
| T-03-07 | Tenant context per transaction (`SET LOCAL`), RLS policy helpers, worker context | P0 | T-03-06, T-01-07 | C1.5, ADR-005 | — | RLS framework | Policy template applied in migrations; workers must set context or fail | In Review |
| T-03-08 | Permission-matrix test generator (every OpenAPI operation × role) | P0 | T-03-06, T-01-08 | C1.4 | — | CI job | Fails when an operation lacks a matrix row | In Review |
| T-03-09 | Cross-tenant negative test harness (API + direct SQL with app role) | P0 | T-03-07 | C1.5 | — | Test suite | Template applied to every tenant table | In Review |
| T-03-10 | Invitations: create (admin/establishment admin), accept, role binding | P0 | T-03-06 | C1.8 | SH-05 | M01 invitations | Expired/used tokens rejected; audit events | In Review |

### WS04 · Core domain & data

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-04-01 | Audit module M12: AuditWriter (transactional), hash chain, INSERT-only grants + trigger, daily verify + anchor | P0 | T-01-07 | C7.4, BR-08, ADR-008 | — | M12 | UPDATE/DELETE rejected for all roles; tamper detected by verifier | In Review |
| T-04-02 | Transactional outbox, BullMQ relay, Idempotency-Key middleware | P0 | T-01-07 | RFP §4.3, ADR-007 | — | Outbox infra | Exactly-once effect tests; replayed request returns same result | In Review |
| T-04-03 | Reference data M05: versioned occupations, job families, skills, economic activities; importer; Arabic-normalized search | P0 | T-01-07 | TR-04, AI-02 | — | M05 | Import sample taxonomy; new job family via data only | In Review |
| T-04-04 | Localization-decision table and tag derivation (source + update date) | P0 | T-04-03 | C3.7, BR-07 | — | M05 + M04 helper | Tag derived from occupation; source/date always present | In Review |
| T-04-05 | Establishments M02: register, activate/suspend/reject, RLS, events | P0 | T-03-07, T-04-01 | C3.1, C1.7 | — | M02 API | Status transitions audited; cross-tenant tests | In Review |
| T-04-06 | Consents M09: purposes, versioned texts, grant/withdraw, consent guard API | P0 | T-03-07, T-04-01 | C7.1, BR-05 | — | M09 API | Guard blocks processing without consent; text version stored | In Review |
| T-04-07 | Candidates M03: profile CRUD; `person_identity` with column encryption (local KMS stub) | P0 | T-04-06 | C2.1, N9 | — | M03 API | Identifiers encrypted at rest; never in logs | In Review |
| T-04-08 | CV upload: presigned quarantine upload, CvDocument status machine, ObjectStoragePort (MinIO) | P0 | T-04-07 | C2.2, ADR-015 | — | M03 + M14 storage | Size/type enforced server-side; consent required | In Review |
| T-04-09 | Candidate skills CRUD with provenance; `candidate.skills_changed` event | P0 | T-04-07, T-04-03 | C2.5 | — | M03 API | Provenance kept; audit; event emitted | In Review |
| T-04-10 | Vacancies M04: CRUD, lifecycle state machine, publish guard (active establishment) | P0 | T-04-05 | C3.2, C3.3, C3.4, BR-06 | — | M04 API | Transition table tests; publish blocked when inactive | In Review |
| T-04-11 | Vacancy classification + skills confirmation API; `vacancy.ready_for_matching` event | P0 | T-04-10, T-04-04 | C3.5, C3.6, C3.7, TR-03 | — | M04 API | Match not triggerable before confirmation; no sector column | In Review |
| T-04-12 | Data-subject requests lifecycle + deletion saga (rows, embeddings, objects, caches) | P0 | T-04-06, T-04-08, T-05-07 | C7.3 | — | M09 DSR | Deletion verified across all stores; audit | Not Started |
| T-04-13 | Retention job framework (configurable periods) | P0 | T-04-12 | RFP §4.5 | — | Scheduler jobs | Jobs delete per config; dry-run report | Blocked (OD-08 values) |

### WS05 · AI service & evaluation

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-05-01 | AI internal API contract (`ai.yaml`), job model, idempotency, signed callbacks | P0 | T-01-04, T-01-06 | X1, ADR-007 | — | AI API | Contract tests (Schemathesis) pass | In Review |
| T-05-02 | Model gateway A07: provider interface, stub + local provider, masking verifier hook, cost metering, caps (80 % alert, 100 % stop + fallback), version tags | P0 | T-05-01 | C4.7, AI-11, AI-14, AI-15 | — | Gateway | Unmasked payload refused; cap behaviour tested | In Progress |
| T-05-03 | PII masking A02 (rules + NER, ar/en) and independent test set | P0 | T-05-01 | C4.7, TR-02, ADR-020 | — | Masking module + test set | 100 % pass on test set; typed placeholders | In Progress |
| T-05-04 | Ingestion A01: ClamAV port, DOCX/PDF text, OCR (ara+eng), Arabic normalization with offset map | P0 | T-05-01 | C2.2, C2.3, AI-01 | — | Ingestion module | EICAR blocked; scanned PDF yields text; offsets map to original | In Progress |
| T-05-05 | CV skill extraction A03: schema-constrained output, taxonomy mapping, spans, confidence, injection defences | P0 | T-05-02, T-05-03, T-05-04, T-04-03 | AI-02, AI-12, C2.4 | — | Extraction module | Schema-valid outputs only; spans exist in source; F1 reported | In Review |
| T-05-06 | Vacancy extraction and classification suggestion | P0 | T-05-05 | AI-03, C3.5, C3.6 | — | Extraction module | Required vs preferred; occupation suggestion with confidence | In Review (11 Dec 2026: built and verified locally on synthetic data, CI not run; `docs/evidence/MS-3/vacancy-extraction-t-05-06.md`) |
| T-05-07 | Embeddings A04 for profiles, vacancies, skills; pgvector writes; purge API | P0 | T-05-02, T-01-07 | C4.1, C7.2 | — | Embeddings module | HNSW index; purge removes vectors | In Review (12 Dec: profile, vacancy and reference-skill vectors with BGE-M3 on local ONNX, HNSW, purge on withdrawal and close; local evidence `docs/evidence/MS-3/embeddings-t-05-07.md`, CI not run) |
| T-05-08 | Matcher A05: logged hard filters, HNSW recall, composite score (5 components, versioned weights), feature allow-list, determinism | P0 G2 | T-05-07 | C4.1, C4.2, BR-03, BR-07, AI-04, AI-06, AI-07, AI-16 | — | Matcher | Same inputs ⇒ same ranking; protected attributes rejected; p95 < 5 s @ 10k synthetic | In Review (12 Dec: deterministic scorer with allow-list, flag-only logged checks, HNSW/exact recall, match runs; 10k synthetic p95 1.11 s per run, 2.67 s from publication; local evidence `docs/evidence/MS-3/matcher-t-05-08.md`, CI not run) |
| T-05-09 | Explanations A06: reason codes, bilingual templates, grounding validator, optional LLM phrasing | P0 G2 | T-05-08 | C4.2, AI-05, AI-08, ADR-012 | — | Explanations | ≥ 3 reasons per result; no ungrounded skill cited | In Review (12 Dec: reason codes, `reasons-v1` Arabic and English templates, grounding checks in the AI service and in core, optional phrasing built but off; live run 4,000 results all with 7–8 reasons, 0 ungrounded citations; local evidence only, `docs/evidence/MS-3/explanations-t-05-09.md`) |
| T-05-10 | Evaluation harness A08: manifest, metrics (P@5, NDCG@10, F1 per language/family, latency, cost/match, exposure gap, masking rate), CI job, report | P0 G2 | T-05-05, T-05-08 | AI-09, AI-10, AI-17, AI-18, X7 | — | Harness + report template | Runs on dev set in CI; breakdown by language & job family; reviewer overrides exported as evaluation signal | In Review (12 Dec: synthetic reference set eval-synth-v1, 40 vacancies, 880 graded pairs; harness reports P@5, NDCG@10 with 95 % intervals, F1 per language and family, grounding, masking, exposure gap, latency, cost; recorded run with local BGE-M3 and NER meets every provisional target; CI job written but not run (billing); override export waits for T-06-05; G-A grader and κ not run (CF-13); `docs/evidence/MS-3/harness-registry-injection.md`) |
| T-05-11 | Model registry and release gate (change ⇒ harness re-run) | P0 | T-05-10 | AI-11, TR-01 | — | Registry | Release blocked without fresh evaluation | In Review (12 Dec: `model-registry.json` with six components; `registry check` blocks a release when any component file changed since the recorded evaluation, or when no report used the release models; first evaluation recorded; CI step written, not run) |
| T-05-12 | Preliminary benchmark of hosting Options A/B with a standalone metric script on a small labelled sample, for the Gate 1 hosting decision; confirmed by the full harness (T-05-10) and cost per match at Gate 2 | P0 G1 | T-00-06, T-00-04 | RFP §4.9, OD-05 | — | `docs/ai/model-benchmark-report.md` | Quality, latency, cost, licence per candidate | In Review (option (a) approved 10 Dec 2026; quality, latency and licence measured for 5 embedding and 2 small LLM candidates; cost per match pending in-Kingdom prices, 7B-class LLMs need option c or d) |
| T-05-13 | AI monitoring metrics: override rate, confidence, drift; alerts | P0 | T-05-11, T-06-05 | AI-13 | AD-07 | Monitoring jobs | Metrics visible; alert thresholds configurable | Not Started |
| T-05-14 | AI evaluation re-run on the MVP against frozen thresholds for acceptance (Gate 3) | P0 G3 | T-05-11, T-07-20 | X7, AI-10 | — | Acceptance evaluation report | Metrics at or above frozen thresholds by language and job family | Not Started |

### WS06 · Matching, review & pipeline

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-06-01 | Match-run orchestration M06: triggers, outbox dispatch, callbacks, persist results/components/reasons/versions, display caps | P0 G2 | T-04-02, T-04-11, T-05-08, T-05-09 | C4.1, C4.2, ADR-017 | — | M06 | Idempotent reruns; every result has versions + ≥ 3 reasons | In Progress: read slice built early for A-13 (D-25): audited admin ranked-list API and screen, employer matching status; local checks only (`docs/evidence/MS-3/ranked-list-admin.md`); triggers, display caps and reruns remain MS-4 |
| T-06-02 | CV processing orchestration M03 ↔ AI with status updates and 60 s SLA metric | P0 G2 | T-04-08, T-05-05, T-04-02 | C2.4, C2.7 | — | Flow | Skills stored with spans; SLA metric emitted | In Review |
| T-06-03 | Rematch triggers: candidate skills (≤ 15 min), vacancy change, config change | P0 | T-06-01, T-04-09 | C2.6 | — | Schedulers | Edit → new run ≤ 15 min (test) | Not Started |
| T-06-04 | Review assignments + queue API M07 | P0 G2 | T-06-01 | C4.3 | — | M07 | Reviewer sees only assigned vacancies (RLS) | Not Started |
| T-06-05 | Review decisions (approve/remove/reorder/add) with mandatory reason; override store | P0 G2 | T-06-04 | C4.3, C4.5 | — | M07 | 400 without reason; audit per decision | Not Started |
| T-06-06 | Override preservation across rematch with regression tests | P0 G2 | T-06-05, T-06-03 | BR-04, C4.5 | — | M06/M07 | Removed stay removed; added stay; pins respected | Not Started |
| T-06-07 | Shortlist publish → `approved_shared`; BR-01 enforcement in employer read models + RLS view | P0 G2 | T-06-05, T-06-08 | BR-01, C4.4 | — | M07/M08 | Negative tests: no employer access before approval (Sev-1 guard) | Not Started |
| T-06-08 | Application aggregate + 8-status state machine as data; transitions API; reason codes | P0 G2 | T-04-01 | C5.1, C5.2, BR-02, ADR-009 | — | M08 | Exhaustive transition tests; no system-actor rejection | Not Started |
| T-06-09 | Interviews: employer slots, candidate confirmation, outcome | P0 G2 | T-06-08 | C5.3 | — | M08 | Status moves only on candidate confirmation | Not Started |
| T-06-10 | Offers (issue, accept/decline) and joining confirmation | P0 G2 | T-06-08 | C5.4, C5.5 | — | M08 | Correct transitions and reason codes | Not Started |
| T-06-11 | Offer-readiness indicator derivation (configurable N, k) | P0 | T-06-07 | C4.6 | — | M06 | Rule-table tests for ready/near/gap | Not Started |
| T-06-12 | Consent-withdrawal propagation ≤ 24 h: pool exclusion, purge, close `matched`, SLA monitor | P0 | T-04-06, T-05-07, T-06-08 | C7.2 | — | M09/M06 | Accelerated-clock test; alert on breach | Not Started |
| T-06-13 | Skills gap M13 + pathway selection | P1 | T-06-01, T-04-03 | C8.1, C8.2 | — | M13 | Gap = missing required skills; ≥ 1 approved pathway | Not Started |
| T-06-14 | Reviewer operating-model settings (platform / establishment / hybrid, per tenant and job family), permission resolution, RLS for establishment specialists | P0 G2 | T-03-05, T-06-05 | C4.3, C4.4, BR-01, SEC-02 | AD-04, EM-12, RV-01 | M02, M07 | Doc 19 §3 matrix passes as permission tests; cross-tenant test proves ES isolation | Not Started (build all options as configuration; enable none until OD-01, OD-22 decided) |
| T-06-15 | Joining confirmation by seeker and dispute task in reviewer queue | P0 G2 | T-06-10 | C5.5 | EM-11, SK-10, RV-01 | M08 | Doc 18 §5 flow passes E2E; indicators count confirmed joining only | Not Started (needs OD-14, OD-24 by week 10) |

### WS07 · Primary journeys (UI)

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-07-01 | Seeker first run: invitation, consents, home | P0 G2 | T-02-09, T-03-05, T-03-10, T-04-06 | C1.8, C7.1 | SH-05, SK-01, SK-02 | Screens | J-SK-1 steps 1–5 pass E2E | In Review |
| T-07-02 | Seeker profile (manual entry, autosave) | P0 G2 | T-07-01, T-04-07 | C2.1 | SK-03 | Screen | Validation per doc 11 | In Progress |
| T-07-03 | CV upload with staged processing | P0 G2 | T-07-01, T-06-02 | C2.2, C2.3, C2.4 | SK-04 | Screen | All error states in doc 08 J-SK-1 | In Progress |
| T-07-04 | Skills review and confirmation | P0 G2 | T-07-03, T-04-09 | C2.5 | SK-05 | Screen | Evidence spans bidi-isolated; confirm sets eligibility | In Progress |
| T-07-05 | Nominations list and detail (reasons + disclaimer) | P0 G2 | T-06-07 | C5.1, C4.8 | SK-06, SK-07 | Screens | Only `approved_shared+` visible (OD-18 default) | Not Started |
| T-07-06 | Interview slot, offer response, joining confirmation | P0 G2 | T-07-05, T-06-09, T-06-10 | C5.3, C5.4, C5.5 | SK-08, SK-09, SK-10 | Screens | J-SK-2 E2E | Not Started |
| T-07-07 | Privacy centre and data requests | P0 | T-04-12, T-07-01 | C7.1, C7.2, C7.3 | SK-12, SK-13 | Screens | Withdrawal effect explained; DSR tracked | In Progress |
| T-07-08 | Establishment registration, pending activation, profile | P0 G2 | T-04-05, T-02-09 | C3.1, C1.7 | EM-01, EM-02, EM-13 | Screens | J-EM-1 E2E | In Progress |
| T-07-09 | Vacancies list and editor with extraction trigger | P0 G2 | T-04-10, T-05-06 | C3.3, C3.4 | EM-04, EM-05 | Screens | Autosave; validation | In Progress |
| T-07-10 | Classification card and skills confirmation | P0 G2 | T-07-09, T-04-11 | C3.5, C3.6, C3.7 | EM-06 | Screen | Tag note/source/date shown; confirmation required; resolves R1 finding F-03 (HR officer confirms, edits and sets importance) | In Progress |
| T-07-11 | Vacancy detail (overview, approved shortlist, pipeline) + readiness | P0 G2 | T-07-10, T-06-07, T-06-11 | C4.2, C4.6, C4.8, BR-01 | EM-07 | Screen | Unapproved candidates never rendered | Not Started |
| T-07-12 | Candidate, interview, offer, joining (employer) | P0 G2 | T-07-11, T-06-09, T-06-10 | C5.1–C5.5 | EM-08, EM-09, EM-10, EM-11 | Screens | J-EM-3 E2E; 404 for unapproved | Not Started |
| T-07-13 | Establishment users | P0 | T-03-10 | C1.8 | EM-12 | Screen | Last admin protection | Not Started |
| T-07-14 | Review queue | P0 G2 | T-06-04 | C4.3 | RV-01 | Screen | SLA sort; filters | Not Started |
| T-07-15 | Review workspace + evidence drawer | P0 G2 | T-07-14, T-06-05 | C4.2, C4.3, BR-07 | RV-02, RV-03 | Screens | Reason required; keyboard shortcuts; filters shown | Not Started |
| T-07-16 | Add candidate, publish dialog, decision history | P0 G2 | T-07-15, T-06-07 | C4.3, C4.4, C4.5 | RV-04, RV-05, RV-06 | Screens | J-RV-1/2/3 E2E | Not Started |
| T-07-17 | Skills gap & pathway screen | P1 | T-06-13 | C8.1, C8.2 | SK-11 | Screen | Neutral empty state | Not Started |
| T-07-18 | Settings and transparency pages | P0 | T-02-09 | N12, TR §31 | SH-06, SH-08 | Screens | Hijri toggle works; transparency content per locale | Not Started |
| T-07-19 | English catalogue for all seeker and employer screens | P1 | T-07-01…T-07-13 | C10.1 | all SK, EM | `en` messages | Type-checked completeness; LTR review | Not Started |
| T-07-20 | Playwright E2E for J-SK-1/2, J-EM-1/2/3, J-RV-1/2/3 on synthetic data (ar; mobile + desktop) | P0 G2 | T-07-06, T-07-12, T-07-16 | Gate 2 evidence | — | E2E suite | Green in CI; video artefacts for demo | Not Started |

### WS08 · Dashboards & reporting

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-08-01 | Reporting MVs for six indicators; freshness; reconciliation tests | P0 | T-06-08, T-04-10, T-06-07 | C6.2, C6.3, C6.5, ADR-014 | — | `reporting` schema | 100 % reconciliation with direct SQL on seeded events | Blocked (OD-04 definitions; baseline usable) |
| T-08-02 | Indicators API + CSV export (UTF-8 BOM), RLS scoping | P0 | T-08-01 | C6.1, C6.4 | — | M11 API | CSV equals on-screen values | Not Started |
| T-08-03 | Employer dashboard | P0 | T-08-02, T-02-07 | C6.1 | EM-03 | Screen | Filters; freshness; empty/stale states | Not Started |
| T-08-04 | Admin dashboard with operations tiles | P0 | T-08-02, T-09-01 | C6.2 | AD-01 | Screen | Tiles deep-link to filtered lists | Not Started |

### WS09 · Administration & configuration

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-09-01 | Admin host routing, 15-min idle, TOTP gate | P0 | T-03-03, T-03-05 | C1.3, C1.6 | — | Admin shell | Non-admin blocked; TOTP enforced | Not Started |
| T-09-02 | Establishments & activation | P0 | T-04-05, T-09-01 | C1.7 | AD-02 | Screen | Reason required for reject/suspend | Not Started |
| T-09-03 | Users & roles (invite, CSV batch, grant/revoke, access-review export) | P0 | T-03-10, T-09-01 | SEC-02, SEC-06 | AD-03 | Screen | Admin grant requires confirmation + reason; audited | Not Started |
| T-09-04 | Review assignments | P0 | T-06-04, T-09-01 | C4.3 | AD-04 | Screen | Unassigned vacancies highlighted | Not Started |
| T-09-05 | Reference data import wizard; localization-decision editor | P0 | T-04-03, T-04-04, T-09-01 | TR-04, C3.7 | AD-05 | Screen | Validate → diff → publish | Not Started |
| T-09-06 | Scoring configuration versions + harness trigger | P0 | T-05-10, T-06-01, T-09-01 | AI-06, AI-11 | AD-06 | Screen | Weights sum to 1; approver recorded | Not Started |
| T-09-07 | AI monitoring & cost | P0 | T-05-13, T-05-02, T-09-01 | AI-13, AI-14 | AD-07 | Screen | Caps and alerts visible | Not Started |
| T-09-08 | Consent purposes & texts | P0 | T-04-06, T-09-01 | C7.1 | AD-08 | Screen | Versioning; reason on publish | Not Started |
| T-09-09 | DSR handling | P0 | T-04-12, T-09-01 | C7.3 | AD-09 | Screen | Per-store deletion progress | Not Started |
| T-09-10 | Audit log viewer + chain verification | P0 | T-04-01, T-09-01 | C7.4 | AD-10 | Screen | No edit controls; verify result shown | Not Started |
| T-09-11 | Notification templates | P1 | T-10-03 | C9.2 | AD-11 | Screen | ICU preview; versioning | Not Started |
| T-09-12 | Pathway catalogue | P1 | T-06-13 | C8.2 | AD-12 | Screen | ≥ 1 mapped skill per pathway | Not Started |

### WS10 · Integrations & notifications

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-10-01 | Port interfaces M14 + stub adapters for future external systems | P0 | T-01-03 | X1 | — | M14 | Ports documented in OpenAPI/README; stubs tested | In Review |
| T-10-02 | Real SMS and email adapters | P0 (OTP) / P1 | T-10-01 | C1.1, C9.1 | — | Adapters | Contract tests against provider sandbox | Blocked (provider + sender ID) |
| T-10-03 | Notifications M10: templates, ICU rendering, consent/preference check, dispatch, delivery metrics | P1 | T-10-01, T-04-06, T-06-08 | C9.1, C9.2 | SH-06 | M10 | Only consenting users; p95 ≤ 5 min metric | Not Started |
| T-10-04 | Read-only analytics API for Client BI | P0 | T-08-02 | RFP §4.6 | — | API | Read-only scope; no PII | Not Started |

### WS11 · Security, quality & production readiness

| ID | Description | Pri | Depends on | Requirements | Screens | Expected output | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|
| T-11-01 | AppSec baseline: CSP/security headers, rate limits, validation; ASVS L2 checklist mapping | P0 | T-01-03, T-01-05 | N8 | — | Config + checklist | Headers verified by test; checklist items linked to tasks | In Review |
| T-11-02 | Log PII scrubber + CI test (TS and Python) | P0 | T-01-03, T-01-04 | N6, SEC-05 | — | Logging middleware | Seeded PII never appears in captured logs | Completed |
| T-11-03 | Column encryption with KMS envelope (provider KMS) | P0 | T-04-07 | N9 | — | Crypto service | Key rotation documented; stub replaced | Blocked (KMS/provider) |
| T-11-04 | OWASP LLM Top 10 tests (injection corpus in CVs/vacancies) | P0 | T-05-05, T-05-09 | AI-12 | — | Test suite | Injection attempts never alter outputs beyond schema | In Review (12 Dec: 25-item corpus, Arabic and English, LLM01/02/06/08; 1,300 placements in CVs and vacancies changed no output; phrasing and core text checks hardened; real model not covered (OD-05)) |
| T-11-05 | Load and performance tests (k6): API p95, matching p95, CV SLA | P0 | T-07-20 | N1, N2, AI-16, C2.4, X5 | — | Load reports + capacity model | Targets met in staging; capacity model shows ×10 by configuration | Not Started |
| T-11-06 | OpenTofu modules behind provider-neutral interfaces (doc 23 §12); portable staging first (week 8); in-Kingdom staging, UAT and production provisioned by the implementing company after contracting (D-02 deferred) | P0 | — | X2, N5, N7 | — | `infra/tofu` | `tofu validate` on modules; full rebuild of portable staging from repo | In Review: portable staging part (provider-neutral modules, `tofu validate` and contract tests, Compose stack rebuilt from the repository; verified locally 12 Dec 2026, CI pending billing; `docs/evidence/MS-2/portable-staging.md`); in-Kingdom environments deferred (D-02) |
| T-11-07 | CD to staging/prod, signed images, one-step rollback | P0 | T-11-06 | N5, SEC-03, X2 | — | Pipelines | Live deploy + rollback demo | In Review: `cd.yml` deploys signed archives to portable staging, smoke tests, journeys, one-step and automatic rollback; demonstrated locally 12 Dec 2026, not yet run in GitHub Actions (billing); `docs/evidence/MS-2/portable-staging.md` |
| T-11-08 | Observability dashboards and alerts | P0 | T-11-07 | N3, N6, X3 | — | Dashboards | Alerts for SLOs, queues, cost caps, audit chain | Not Started |
| T-11-09 | Backup/PITR and restore drill runbook | P0 | T-11-06 | N4, X3 | — | Runbook + drill record | RPO 1 h / RTO 8 h achieved | Not Started |
| T-11-10 | Accessibility audit (axe in CI + manual Arabic screen-reader) | P0 | T-07-20 | N11 | all | Audit report | No AA violations open | Not Started |
| T-11-11 | Pen-test readiness, remediation, retest | P0 | T-11-07 | SEC-04, X6 | — | Reports | No open critical/high | Not Started |
| T-11-12 | Runbooks, handover documentation, training | P0 | T-11-07 | X10 | — | Docs | Client team can operate from docs | Not Started |
| T-11-13 | Acceptance and in-Kingdom production go-live: UAT environment, automated scenario-based acceptance suite on synthetic data, defect triage, Client evidence review (CF-14), go-live checklist, hypercare | P0 G3 | T-11-07, T-11-09 | X8, X9 | — | UAT log, go-live checklist | Acceptance suite 100% pass; Client accepts evidence; production deployed and smoke-tested in-Kingdom | Not Started |
| T-11-14 | Project reporting and warranty process: weekly status report template, defect warranty log and SLA | P0 | — | X11, X12 | — | `docs/reports/`, warranty log | Weekly report issued; warranty log ready before go-live | Completed |
| T-11-15 | Hypercare and 90-day warranty operations: defect triage SLA, vulnerability remediation (7 days critical, 30 days high), monthly warranty report, closure report | P0 | T-11-13, T-11-14 | X12, SEC-03 | — | Warranty reports | All warranty defects closed or transferred; closure report accepted | Not Started |

## 3. Evidence notes

(Add one line per completed task: `T-xx-yy — <date> — <PR/commit> — <tests or document>`.)

- T-00-01, T-01-02, T-01-05, T-01-07, T-01-10, T-02-01, T-11-02, T-11-14 — 10 Dec 2026 — MS-0 foundation (develop) — `docs/evidence/MS-0/README.md` §2
- T-02-05 — 10 Dec 2026 — ec13287 (PR #10) — `feedback.test.tsx` focus/Escape/return-focus test; `prefers-reduced-motion` rules in `components.css`; CI ui job green
- T-02-06 — 10 Dec 2026 — 888b3c9 (PR #10) — `data-display.test.tsx` (numeric cells LTR-isolated, RTL arrow keys, pagination); `.mk-mirror` on directional glyphs
- T-02-07 — 10 Dec 2026 — 888b3c9 (PR #10) — `domain.test.tsx` (disclaimer has no dismiss control; reason card bidi isolation)
- T-02-08 — 10 Dec 2026 — 974b7b6, b00afcb — Storybook ar/en toolbar, axe and visual baselines for ar and en run in the CI `ui` job (46 tests)
- T-02-09 — 10 Dec 2026 — 8bcd9ec (PR #11) — `shell.test.tsx` (8), `navigation.test.ts` (4), Shell stories mobile/desktop, keyboard checks in `docs/evidence/MS-1/README.md`
- T-02-11 — 10 Dec 2026 — 8451763 (PR #13) — `apps/web/e2e/prototype.spec.ts` walks every step of the six journeys in ar and en; banner «نموذج واجهات تفاعلي» on every screen; CI `web-e2e` job
- T-02-12 — 10 Dec 2026 — this branch — `docs/ux/usability-report.md`, `docs/evidence/ux/R1/`; 0 open severity-1 findings; CF-12 limitation stated

## 4. Reverse index hints

To find tasks for a requirement, search this file for its ID. Requirements intentionally without implementation tasks: RFP §3.6 exclusions; commercial/legal items (RFP §12–§15).

## 5. Milestone assignment (doc 21)

Every task belongs to exactly one milestone (automated check). Tasks that continue later (for example T-11-06 production instantiation, T-11-08 production dashboards, T-11-13 go-live in MS-10) are listed where they start.

| Milestone | Tasks |
|---|---|
| MS-0 | T-00-01, T-01-01…T-01-10, T-02-01, T-02-02, T-02-03, T-02-10, T-02-13, T-11-02, T-11-14 |
| MS-1 | T-00-02…T-00-10, T-02-04…T-02-09, T-02-11, T-02-12, T-05-12 |
| MS-2 | T-03-01…T-03-10, T-04-01…T-04-11, T-10-01, T-11-01, T-11-03, T-11-06, T-11-07 |
| MS-3 | T-05-01…T-05-11, T-11-04 |
| MS-4 | T-06-01…T-06-11, T-06-14, T-06-15, T-07-01…T-07-06, T-07-08…T-07-16, T-07-18, T-07-20, T-11-08, T-02-14 |
| MS-5 | T-00-11 |
| MS-6 | T-04-12, T-04-13, T-06-12, T-07-07, T-09-01…T-09-05, T-09-08…T-09-10 |
| MS-7 | T-08-01…T-08-04, T-10-02, T-10-04, T-09-06, T-09-07, T-05-13 |
| MS-8 | T-06-13, T-07-17, T-07-19, T-09-11, T-09-12, T-10-03 |
| MS-9 | T-11-05, T-11-09, T-11-10, T-11-11, T-11-13, T-05-14, T-02-15 |
| MS-10 | T-11-12 |
| MS-11 | T-11-15 |
