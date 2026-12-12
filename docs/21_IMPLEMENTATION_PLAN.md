# 21 · Implementation Plan

Status: v0.2, 10 Dec 2026. **Approved as the working execution baseline** (Prof. Mamdouh, 10 Dec 2026) with adjustments applied in this version: no dependency on external human participants (validation is simulated and automated, doc 22); legal opinion non-blocking; cloud recommendation (doc 23) approved before provisioning; repository `malenezi/makanna-mvp` under Prof. Mamdouh's personal account (approved 10 Dec 2026; transfer later if required); deferred human-dependent deliverables kept on record (§11); synthetic data throughout. **MS-0 is authorized.** **MS-2 and MS-3 authorized for implementation on 11 Dec 2026** under the conditions in `docs/evidence/MS-2/execution-plan.md` (D-12); MS-1 stays open pending Client scope approval and Gate 1. This plan turns the architecture (docs 04–06), the experience design (docs 15–20) and the RFP into an executable, dependency-aware sequence. It refines doc 12 (roadmap) and uses the tasks in doc 13. Where this document and doc 12 differ, this document governs.

Weeks follow the RFP's 37-week structure (RFP §9.1). Week 1 starts when the Client confirms the first milestone and provides the repository.

## 1. Planning principles

1. **Gates are fixed points.** Gate 1 (week 5), Gate 2 (week 13, with the right to stop) and Gate 3 (week 37) keep their RFP evidence lists. Nothing after Gate 2 starts before the Gate 2 decision.
2. **Decide before you build.** A module that depends on an open decision does not start until the decision is made, or it is built with all options as configuration and nothing switched on (doc 16 §3). Each milestone lists its decision prerequisites.
3. **Staging from early on.** The RFP requires journeys "complete in staging" by week 11, cost-per-match "measured in staging" at Gate 2, and demos every two weeks in staging. Staging is therefore built in MS-2, not at the end.
4. **Synthetic data only** throughout development and testing, including UAT and acceptance. No real personal or employment information enters any environment during this stage. Environment guard and fixture scans enforce it.
5. **Thin vertical slices.** Each two-week cycle ends with a demo in staging of something a user role can do.
6. **The prototype is a hypothesis.** Three simulated and automated validation rounds (doc 22: AI-assisted review, personas, scenarios, adversarial and accessibility tests) gate design sign-off, Gate 2 and production readiness. **No external recruitment, interviews, workshops or human UAT are project dependencies.** Genuine user validation is a future enhancement.
7. **Traceability is maintained in the register.** Every task carries requirement, screen and dependency IDs; the automated consistency check runs on every change to the blueprint documents.
8. **Evidence for every milestone.** Each milestone closes with an evidence pack in the repository (`docs/evidence/MS-n/`): CI run links, test reports, coverage, security scans, screenshots, decision-log extracts, and a checklist mapping each acceptance criterion to its evidence.

## 2. Milestone overview

| Milestone | Weeks | RFP phase | Exit |
|---|---|---|---|
| **MS-0** Foundation and development environment | 1–3 | 1 | Repo boots, CI green, tokens in place |
| **MS-1** Discovery, decisions and Gate 1 evidence | 1–5 | 1–2 | Scope document approved (wk 3); **Gate 1** (wk 5) |
| **MS-2** Platform core and staging | 4–9 | 3 | Secure multi-tenant core in staging |
| **MS-3** AI pipeline v0 | 4–10 | 3 | AI service evaluated on synthetic dev set |
| **MS-4** Working prototype | 9–13 | 3–4 | Journeys complete in staging (wk 11); **Gate 2** (wk 13) |
| **MS-5** Refinement and MVP planning | 14–15 | 5 | Release plan approved |
| **MS-6** MVP increment 1: privacy, data rights, administration | 16–21 | 6 | Increment accepted in staging |
| **MS-7** MVP increment 2: reporting, AI operations, real messaging | 22–26 | 6 | Increment accepted in staging |
| **MS-8** MVP increment 3: P1 features, English completeness, notifications | 27–31 | 6 | Increment accepted in staging |
| **MS-9** Testing, security and acceptance | 32–35 | 7 | Automated acceptance suite passed, no Sev 1–2, pen-test retest clean |
| **MS-10** Production go-live and handover | 36–37 | 8 | **Gate 3** |
| **MS-11** Hypercare and 90-day warranty | 38–50 | — | Warranty closed |

```mermaid
flowchart LR
  MS0[MS-0 Foundation] --> MS2[MS-2 Platform core and staging]
  MS0 --> MS3[MS-3 AI pipeline v0]
  MS0 --> MS1[MS-1 Discovery and Gate 1]
  MS1 --> MS2
  MS1 --> MS3
  MS2 --> MS4[MS-4 Working prototype, Gate 2]
  MS3 --> MS4
  MS4 --> MS5[MS-5 Refinement]
  MS5 --> MS6[MS-6 Increment 1]
  MS6 --> MS7[MS-7 Increment 2]
  MS7 --> MS8[MS-8 Increment 3]
  MS8 --> MS9[MS-9 Testing, security, UAT]
  MS9 --> MS10[MS-10 Go-live, Gate 3]
  MS10 --> MS11[MS-11 Warranty]
```

## 3. Milestones in detail

Each milestone lists scope (tasks from doc 13), deliverables, dependencies (tasks, decisions, Client inputs), acceptance criteria, testing requirements and its Definition of Done. The **global Definition of Done** for every task is doc 12 §5; milestone DoD adds to it.

### MS-0 · Foundation and development environment (weeks 1–3)

| Item | Content |
|---|---|
| Objective | A buildable, testable, empty-but-correct monorepo with the approved design tokens, so every later task plugs into a working base |
| Scope | T-01-01 … T-01-10; T-02-01, T-02-02, T-02-03, T-02-10, T-02-13 (Direction A tokens); T-11-02 (log scrubber); T-11-14 (weekly reporting template, warranty log shell); T-00-01 (decision log). T-01-01 includes the repository `malenezi/makanna-mvp` (private, Prof. Mamdouh's personal GitHub account, approved 10 Dec 2026; organizational transfer can be arranged later if required) with access model, branch protection and security scanning; T-01-08 includes CI and the CD skeleton |
| Deliverables | Monorepo with web, core-api, ai-service skeletons; Docker Compose local stack; OpenAPI contracts package with codegen; Drizzle migrations, schemas and DB roles; CI pipeline (lint, types, unit, integration, boundary rules, secret scan, SBOM, licence scan); synthetic data generator; design tokens (CSS variables, Tailwind theme, Figma variables JSON) for Direction A; IBM Plex Sans Arabic self-hosted; RTL lint rules; i18n utilities (`formatArabicPlural`, dates, digits); decision log with all 26 ODs |
| Dependencies | D-01 closed: repository created under Prof. Mamdouh's personal account. No product decisions needed |
| Acceptance | Repository lives in the Client's organization; `main` protected (pull request required, 1 approving review, required status checks, no force-push, signed commits recommended, CODEOWNERS); access model documented (org owners from the Client, maintainers and developers as teams, least privilege); `pnpm dev` starts web, core-api and ai-service against the local stack from a clean clone (Windows with WSL2 and macOS/Linux documented); CI blocks a deliberate module-boundary violation, a committed fake secret, a physical-direction CSS property and raw UI text; token file contrast checks pass AA for all text pairs; decision log lists OD-01…OD-26 with owner, needed-by week and status |
| Testing | Smoke test per app; CI self-tests (each guard proven with a failing fixture); unit tests for i18n utilities including all six Arabic plural categories |
| Milestone DoD | Global DoD; README per app; `CLAUDE.md` and docs copied into the repo; setup verified from a clean clone in CI (fresh runner) and on Windows (WSL2); evidence pack `docs/evidence/MS-0/` |
| Effort (indicative) | 10 Claude Code sessions + human review; 3 weeks elapsed |

### MS-1 · Discovery, decisions and Gate 1 evidence (weeks 1–5)

| Item | Content |
|---|---|
| Objective | Approved scope (week 3) and everything Gate 1 needs: architecture, stack, thresholds, cost cap, model hosting, taxonomy, threat model, residency map, clickable prototype validated with users, evaluation plan. Close the Gate D decisions that can be closed now |
| Scope | T-00-02 … T-00-10; T-02-04 … T-02-09, T-02-11, T-02-12; T-05-12 (preliminary benchmark, see note) |
| Deliverables | Requirements specification and user stories with acceptance criteria (T-00-09, scope document); threat model; data-flow and residency map; privacy compliance pack (RoPA, DPIA input, breach procedure, draft consent texts); evaluation plan and annotation guidelines; analytics event plan; model benchmark plan and preliminary results; taxonomy assessment; decision-resolution pack for the Gate D bundle with legal questions (T-00-10); coded component library in Storybook (ar/en); app shell; clickable coded prototype starting from the Phase 2 canvas; validation round R1 report (AI-assisted review and persona walkthroughs, doc 22); synthetic reference dataset with grading rubric (CF-13); cloud deferral and handover requirements recorded (doc 23 §12) |
| Dependencies | MS-0 tokens (T-02-01) for components. Inputs: NDA screen references (wk 0), taxonomy decision OD-06 (wk 3), legal opinion requested in week 1 (non-blocking, doc 19 §9). Decisions due: OD-15 Client confirmation of the provisional model accepted on 10 Dec 2026 (doc 19 §10, wk 5), OD-05, OD-06, OD-13, quality thresholds, and acceptance of deviations CF-12, CF-13, CF-14 (Gate 1). **No external participants needed** |
| Acceptance | Client approves the scope document (wk 3); Gate 1 signed and recorded in the decision log: ADRs moved to *Accepted* or *Rejected*, thresholds frozen, cost cap set, hosting option chosen; validation round R1: every screen reviewed against the rubric, persona walkthroughs of the core journeys in Arabic and English completed, no open severity-1 finding; prototype passes automated RTL and AA checks |
| Testing | Storybook a11y checks (axe) and visual regression in ar/en; component unit tests; R1 simulated validation (doc 22) |
| Milestone DoD | Gate 1 evidence pack complete against RFP §2 list; decision log updated; doc 14 updated |
| Note | Gate 1 must choose a hosting option, but the full harness arrives in MS-3. The plan runs a **preliminary benchmark** in weeks 3–5 with a minimal metric script on a small labelled sample (T-05-12, early slice), and confirms cost per match at Gate 2. This is a known schedule risk (§8 R-03) |

### MS-2 · Platform core and staging (weeks 4–9)

| Item | Content |
|---|---|
| Objective | A secure, multi-tenant core with domain data, audit and identity, deployed to a portable staging environment with continuous delivery (in-Kingdom cloud staging follows contracting, D-02) |
| Scope | T-03-01 … T-03-10; T-04-01 … T-04-11; T-10-01; T-11-01; T-11-03; T-11-06 (IaC, staging first); T-11-07 (CD to staging) |
| Deliverables | Keycloak realm as code with SMS OTP (console adapter), admin TOTP, Arabic theme; OIDC in web; permission guard and generated permission-matrix tests; tenant context and RLS with cross-tenant negative suite; invitations recording the inviter; hash-chained audit log; outbox; versioned reference data; establishments, consents, candidates (encrypted identity), CV upload to quarantine, candidate skills, vacancies, classification; port interfaces; AppSec baseline; column encryption via KMS; staging environment in-Kingdom with CD, signed images and one-step rollback |
| Dependencies | MS-0. Decisions: OD-15 (permission matrix), OD-08 schema part (retention metadata), OD-21 (consent text names the inviter; invitations limited to test users until decided). Cloud is deferred until contracting (D-02, doc 23 §12): staging runs as a **portable staging environment** (same images and Compose/OpenTofu-ready configuration, hosted on a developer-controlled machine or CI runner, synthetic data only) until the implementing company provisions the in-Kingdom environment. No cloud account is opened |
| Acceptance | Permission-matrix test covers 100% of operations × roles; cross-tenant negative suite passes (API and direct SQL); OTP rules verified by time-travel tests; audit tamper test detects modification; consent guard blocks CV upload without consent; vacancy publish blocked for non-activated establishments (BR-06); portable staging reachable, deployed from `main` by CD, rollback demonstrated; first biweekly demo in staging by week 8; OpenTofu modules validated (`tofu validate`) without provisioning |
| Testing | Unit (state machines 100%), integration with Testcontainers, contract tests, permission and cross-tenant suites, OTP time-travel tests, IaC plan checks |
| Milestone DoD | Global DoD; OpenAPI published for all MS-2 modules; staging runbook (deploy, rollback) |

### MS-3 · AI pipeline v0 (weeks 4–10)

| Item | Content |
|---|---|
| Objective | End-to-end AI processing that meets the AI contract, behind provider-neutral ports, and can be evaluated by language and job family |
| Scope | T-05-01 … T-05-11; T-11-04 |
| Deliverables | AI internal API; model gateway with stub and local provider, masking verifier, cost metering and caps; PII masking with independent test set; ingestion with ClamAV and Arabic/English OCR; CV and vacancy extraction mapped to the chosen taxonomy; embeddings; matcher with logged hard filters and five-component composite score; template-first explanations with grounding validator; evaluation harness in CI; model registry and release gate; LLM security tests |
| Dependencies | MS-0; OD-06 taxonomy (wk 3) for T-04-03 import; OD-05 hosting option (Gate 1) for the real provider adapter; synthetic graded dev and frozen sets from the generator and rubric (CF-13). Works with stub provider and sample taxonomy until OD-05/OD-06 |
| Acceptance | Masking test set 100%; determinism (same inputs, same ranking); every result has ≥ 3 grounded reasons; protected attributes absent from features (test); harness reports P@5, NDCG@10, F1 per language and job family, latency, cost per match; injection corpus produces no instruction-following; no provider name appears outside admin configuration |
| Testing | pytest unit and contract (Schemathesis); harness in CI on dev set; injection corpus; masking set; determinism tests |
| Milestone DoD | Global DoD; evaluation report v0 on synthetic dev set; model card draft |

### MS-4 · Working prototype and Gate 2 (weeks 9–13)

| Item | Content |
|---|---|
| Objective | Both journeys working end-to-end on synthetic data in staging, with the reviewer step, evaluated on the frozen dataset, ready for the Client's continue / redesign / stop decision |
| Scope | T-06-01 … T-06-11, T-06-14, T-06-15; T-07-01 … T-07-06, T-07-08 … T-07-16, T-07-18, T-07-20; T-11-08 (staging observability); T-02-14 (validation round R2) |
| Deliverables | Match orchestration, CV processing flow, rematch triggers; review queue, workspace, decisions, overrides, shortlist publication with BR-01 enforcement; reviewer operating-model settings (all options available, none enabled until decided); eight-status state machine as data; interviews, offers, joining confirmation; readiness indicator; seeker, employer (vacancy file) and reviewer screens in Arabic; settings and transparency pages; Playwright E2E; staging dashboards; Gate 2 evaluation report by language and job family (synthetic frozen set, CF-13); cost-per-match measured in staging; R2 validation report; recommendation |
| Dependencies | MS-2, MS-3, MS-1 design system. **Decisions: OD-01, OD-22, OD-19, OD-03 by week 9; OD-14, OD-24 by week 10.** The legal opinion does not block this milestone: T-06-14 ships with every reviewer model available and exercised by tests; none is enabled as a production default until the opinion arrives (doc 19 §9). OD-25 and OD-26 stay open; no behaviour is built for them |
| Acceptance | Journeys J-SK-1, J-SK-2, J-EM-1…3, J-RV-1…3 complete in staging by week 11; E2E suite green in Arabic on mobile and desktop viewports; zero paths deliver a candidate to an employer without approval (negative tests); overrides survive rematch; CV skills ≤ 60 s p95 on synthetic load; consent withdrawal stops processing; frozen synthetic dataset evaluation run by the documented procedure; cost per match within the Gate 1 cap; Gate 2 decision recorded |
| Testing | E2E (Playwright), state-machine tests 100%, negative BR-01 suite, rematch regression, performance smoke for CV SLA, a11y automated checks on all new screens, R2 persona, scenario and adversarial runs |
| Milestone DoD | Global DoD; Gate 2 evidence pack (RFP §2); demo recording; known-issues list with severities |

### MS-5 · Refinement and MVP planning (weeks 14–15)

| Item | Content |
|---|---|
| Objective | Act on Gate 2 and validation findings; re-baseline architecture, backlog and release plan for three increments |
| Scope | T-00-11 |
| Deliverables | Updated architecture (doc 04, ADRs); release plan with increment scopes; refreshed task register and estimates; updated risk register; decisions due list for increments |
| Dependencies | Gate 2 "continue" decision |
| Acceptance | Client approves the release plan |
| Testing | — |
| Milestone DoD | Docs 04, 12, 13, 14, 21 updated and consistent (automated check) |

### MS-6 · MVP increment 1: privacy, data rights, administration (weeks 16–21)

| Item | Content |
|---|---|
| Scope | T-04-12, T-04-13; T-06-12; T-07-07; T-09-01 … T-09-05, T-09-08 … T-09-10 |
| Deliverables | Data-subject requests with deletion saga across rows, embeddings and objects; retention framework; consent-withdrawal propagation within 24 h; seeker privacy centre; admin console: host routing with TOTP, establishments and activation, users and roles with access-review export, review assignments and operating-model panel, reference data, consent texts, DSR handling, audit viewer with chain verification |
| Dependencies | MS-4; OD-08 values (final values can still change before week 30 as configuration); **OD-26 needed by week 21** if any cross-nomination behaviour is wanted |
| Acceptance | DSR deletion verified across all stores; consent withdrawal removes the candidate from matching within 24 h (accelerated clock test + SLA monitor); every admin action audited; access-review export lists all grants; increment demonstrated and accepted in staging |
| Testing | Integration and E2E for each admin journey (J-AD-1…4, J-AD-6); deletion saga chaos test; retention job tests with time travel |

### MS-7 · MVP increment 2: reporting, AI operations, real messaging (weeks 22–26)

| Item | Content |
|---|---|
| Scope | T-08-01 … T-08-04; T-10-02 (real SMS for OTP, email); T-10-04; T-09-06, T-09-07; T-05-13 |
| Deliverables | Six indicators as reporting views with freshness and reconciliation; indicators API and CSV; employer and admin dashboards; real SMS and email adapters; read-only analytics API for Client BI; scoring configuration versions with harness trigger; AI monitoring and cost screens; override, confidence and drift metrics |
| Dependencies | MS-6; OD-04 indicator definitions; SMS sender ID registered (D-03, started week 3); **OD-25 needed by week 26** if the "request another list" action is wanted (doc 18 §9) |
| Acceptance | Indicators reconcile 100% with direct event queries; refresh ≤ 15 min; CSV equals screen; real OTP delivered within target; cost tiles reconcile with gateway metering; joining figures labelled «بتأكيد المنشأة»; increment accepted in staging |
| Testing | Reconciliation suite; contract tests for adapters; dashboard E2E; load smoke on indicator queries |

### MS-8 · MVP increment 3: P1 features, English completeness, notifications (weeks 27–31)

| Item | Content |
|---|---|
| Scope | T-06-13, T-07-17, T-07-19, T-09-11, T-09-12, T-10-03 |
| Deliverables | Skills gap and pathways; English catalogue for all seeker and employer screens with type-checked completeness; notifications with templates, consent and preference checks |
| Dependencies | MS-7; pathway catalogue content (Client). P1 items may be deferred by the Client without affecting P0 acceptance (RFP §3.2) |
| Acceptance | Gap shown with ≥ 1 approved pathway per pair; notifications p95 ≤ 5 min only to consenting users; English completeness check passes; increment accepted in staging |
| Testing | E2E in English on the same journeys; notification consent tests; i18n completeness test |

### MS-9 · Testing, security and acceptance (weeks 32–35)

| Item | Content |
|---|---|
| Scope | T-11-05, T-11-09, T-11-10, T-11-11; T-05-14 (AI evaluation re-run); T-02-15 (validation round R3); T-11-13 (acceptance part) |
| Deliverables | System test report; load and performance report (k6); restore drill record; accessibility audit (automated + manual Arabic screen reader); penetration test by a Client-approved third party, remediation and retest; AI evaluation re-run on the MVP against frozen thresholds; R3 validation report; UAT environment with the automated scenario-based acceptance suite, acceptance log, and Client acceptance review of the evidence pack (CF-14) |
| Dependencies | MS-8; pen-test firm contracted by week 28 (D-05). Synthetic data only, so the DPIA is not a dependency of acceptance; it remains a precondition for any later use with real personal data |
| Acceptance | No open Severity 1 or 2 defects, ≤ 10 Severity 3 with a correction plan (RFP §9.2); pen test retest shows no open critical or high; N1 and AI-16 targets met; restore meets RPO 1 h / RTO 8 h; WCAG 2.1 AA; AI metrics at or above frozen thresholds; R3 targets met (doc 22 §4); automated acceptance suite 100% pass; Client accepts the evidence pack |
| Testing | Full regression (unit, integration, E2E ar/en), load, security, AI harness, a11y, R3 simulated validation |

### MS-10 · Production go-live and handover, Gate 3 (weeks 36–37)

| Item | Content |
|---|---|
| Scope | T-11-13 (go-live part, started in MS-9), T-11-12, T-11-08 (production observability), T-11-06/T-11-07 (production environment instantiated) |
| Deliverables | Production in-Kingdom, deployed by CD with signed images; go-live checklist; smoke tests; runbooks; documentation; design system handover (Figma source and coded components, RFP §8); training records; handover of repositories and accounts |
| Dependencies | MS-9 sign-off; production accounts and KMS; go/no-go meeting |
| Acceptance | Gate 3 evidence (RFP §2): acceptance sign-off on the automated acceptance evidence (CF-14), AI re-run, pen test and retest, load test, restore drill, runbooks, handover and training records; production deploy and rollback demonstrated |
| Testing | Production smoke tests; rollback rehearsal; synthetic monitoring |

### MS-11 · Hypercare and 90-day warranty (weeks 38–50)

| Item | Content |
|---|---|
| Scope | T-11-15 |
| Deliverables | Hypercare for the first 2 weeks (daily check-in); defect triage with severity SLAs; vulnerability remediation within 7 days (critical) and 30 days (high) (RFP §7); monthly warranty report; warranty closure report |
| Dependencies | Gate 3 |
| Acceptance | All warranty defects closed or transferred by agreement; closure report accepted |

## 4. Decision-resolution plan

Decisions are resolved **before** the module they affect (doc 16 §3). The calendar below works back from each module's start.

| Week | Decisions due | Why then | Prepared by |
|---|---|---|---|
| 1 | Request legal opinion on operating model (feeds OD-01, OD-21, OD-22); **non-blocking** | Needed before enabling production defaults | T-00-10 decision pack |
| 3 | OD-06 taxonomy; scope document | RFP §11.2; taxonomy import | T-00-07, T-00-09 |
| 3 | Cloud selection **deferred until the implementing company is contracted** (doc 23 §12); not a blocker | Portable staging by week 8 | Doc 23 |
| 5 (Gate 1) | OD-15 confirm proposed model (doc 19 §10); accept deviations CF-12…CF-14; OD-05 hosting and cost cap; OD-13 dataset; quality thresholds; ADR acceptance | Identity module starts; Gate 1 | T-00-01, T-05-12 |
| 6 | OD-08 retention (schema categories) (OD-21 built as configuration; not blocking) | Candidate and consent modules | T-00-08 |
| 9 | OD-19 masking; OD-03 statuses and transitions (OD-01, OD-22 built as configuration; not blocking) | Review and pipeline modules | T-00-10, doc 18, doc 19 |
| 10 | OD-14 joining confirmation; OD-24 dispute routing | Joining features | doc 18 §5 |
| 21 | OD-26 cross-nomination effect | Increment 1 scope | doc 18 §9 |
| 26 | OD-25 request another list; OD-04, OD-02, OD-07, OD-16, OD-17, OD-18, OD-20, OD-23, OD-12 | Before UAT preparation | doc 16 |
| Before go-live | OD-01, OD-21, OD-22 production defaults (after legal opinion); OD-08 final values (DPIA) | Real users and real data, outside this stage | Doc 19 §9 |

**Escalation rule.** If a decision is one week late, the weekly report flags it red with the affected tasks. If two weeks late, the module is built with all options available as configuration and none enabled, and the schedule impact is stated.

## 5. Environments

| Environment | Purpose | Location | Data | Built in | Access |
|---|---|---|---|---|---|
| Local | Development | Developer machine (Docker Compose) | Synthetic | MS-0 | Developers |
| CI | Automated checks, ephemeral Testcontainers | CI runners (no persistent data) | Synthetic fixtures | MS-0 | Pipeline |
| Staging | Biweekly demos, journeys, Gate 2 cost measurement, increment acceptance | Portable staging until contracting; then in-Kingdom cloud chosen with the implementing company (D-02) | Synthetic only (environment guard) | MS-2 (live by week 8) | Team, Client reviewers, test accounts |
| UAT | Automated acceptance suite and Client evidence review | In-Kingdom; production-like | Synthetic only | MS-9 | Team, Client reviewers |
| Production | Production-ready MVP; real users and data only after DPIA and legal opinion (outside this stage's dependencies) | In-Kingdom | Synthetic smoke data at go-live | MS-10 | Users per role |

Rules: infrastructure as code (OpenTofu) for staging, UAT and production; same images promoted between environments; secrets in the provider's secret manager; no production data copied to lower environments; backups and logs stay in the Kingdom.

## 6. Security, integration, testing and deployment plan

| Area | Plan | When | Tasks |
|---|---|---|---|
| Threat model | STRIDE per container + OWASP LLM Top 10; each threat linked to a mitigation task | MS-1 | T-00-02 |
| Secure development | Peer review of all code; secret scanning; SAST; dependency and container scans; SBOM; signed images | From MS-0 | T-01-08, T-11-07 |
| Identity and access | Keycloak, SMS OTP, admin TOTP, least privilege, permission-matrix tests, quarterly access review export | MS-2, MS-6 | T-03-*, T-09-03 |
| Tenant isolation | RLS with cross-tenant negative suite on every tenant table | MS-2 onward | T-03-07, T-03-09 |
| Data protection | Column encryption with KMS; PII scrubber; masking before any model call; DSR and retention | MS-2, MS-3, MS-6 | T-11-03, T-11-02, T-05-03, T-04-12, T-04-13 |
| AI security | Injection corpus, grounding validator, provider-neutral gateway with caps | MS-3 | T-11-04, T-05-02, T-05-09 |
| Integrations | Ports with stub adapters from MS-2; real SMS/email in MS-7; read-only BI API in MS-7; no government integrations (RFP §3.6) | MS-2, MS-7 | T-10-01, T-10-02, T-10-04 |
| Testing | Doc 12 §6 levels; E2E from MS-4; full regression in MS-9 | Continuous | All |
| Deployment | CD to staging from MS-2; UAT and production promoted from the same images; one-step rollback | MS-2, MS-9, MS-10 | T-11-06, T-11-07, T-11-13 |
| Observability | Logs, metrics, traces (OpenTelemetry); dashboards and alerts in staging (MS-4), production (MS-10) | MS-4, MS-10 | T-11-08 |
| Recovery | Backups with point-in-time recovery; restore drill meeting RPO 1 h / RTO 8 h | MS-9 | T-11-09 |
| Pen test | Client-approved third party; remediation; retest | MS-9 | T-11-11 |

## 7. Critical path and parallel streams

```mermaid
gantt
  dateFormat X
  axisFormat %s
  title Indicative sequence (weeks)
  section Foundation
  MS-0 Foundation                 :a0, 0, 3
  section Gate 1
  MS-1 Discovery and Gate 1       :a1, 0, 5
  section Build
  MS-2 Platform core and staging  :a2, 3, 6
  MS-3 AI pipeline v0             :a3, 3, 7
  MS-4 Working prototype, Gate 2  :a4, 8, 5
  section MVP
  MS-5 Refinement                 :a5, 13, 2
  MS-6 Increment 1                :a6, 15, 6
  MS-7 Increment 2                :a7, 21, 5
  MS-8 Increment 3                :a8, 26, 5
  section Acceptance
  MS-9 Testing, security, UAT     :a9, 31, 4
  MS-10 Go-live, Gate 3           :a10, 35, 2
  MS-11 Warranty                  :a11, 37, 13
```

**Critical path to Gate 2:** T-01-01 → T-01-07 → T-03-06 → T-03-07 (RLS) → T-04-05 → T-04-10 → T-04-11 → T-06-01 (also needs T-05-08, T-05-09) → T-06-04 → T-06-05 → T-06-07 → T-07-11 → T-07-16 → T-07-20 → Gate 2.

**Critical external dependencies:** taxonomy (OD-06) by week 3; hosting decision and model access (OD-05) at Gate 1; pen-test firm by week 28. The legal opinion is tracked but does not block development. No human participants are dependencies.

**Parallel streams:** AI (MS-3) runs beside platform core (MS-2); design system and prototype (MS-1) run beside foundation; documentation work (T-00-*) runs from week 1.

## 8. Delivery risks

| ID | Risk | Effect | Mitigation |
|---|---|---|---|
| R-01 | Legal opinion late | Production defaults for reviewer model cannot be set | Non-blocking by design: all options built and tested; defaults set before go-live |
| R-02 | Cloud accounts late | No staging for demos and Gate 2 cost measurement | Provider-neutral IaC; temporary staging in a Client-approved in-Kingdom account; escalate at week 3 |
| R-03 | Gate 1 needs a hosting decision before the full harness exists | Weak evidence for the decision | Preliminary benchmark (MS-1 note); confirm at Gate 2; switching cost kept low by the gateway port |
| R-04 | Synthetic reference data does not reflect real CVs | Gate 2 metrics overstate quality (CF-13) | Realistic generator with Arabic, English, mixed and scanned CVs; rubric reviewed by the technical partner; limitation stated in the Gate 2 report |
| R-05 | Arabic quality below threshold | Gate 2 stop or redesign | Error analysis by job family from week 8; fallback approaches |
| R-06 | Simulated validation misses problems real users would hit | Adoption risk after launch (CF-12) | Multiple personas incl. low-literacy and screen-reader cards; adversarial suite; genuine user validation offered as a future enhancement |
| R-07 | Reviewer workload higher than expected | Pilot adoption | Keyboard workflow, preset reasons, job-family assignment, SLA timers |
| R-08 | Scope creep from strategy documents | Schedule | Strategy-only items labelled proposed; change requests only |

## 9. Client inputs and delivery decisions (not product decisions)

| ID | Input or decision | Needed by | Blocks | RFP ref |
|---|---|---|---|---|
| D-01 | **Closed 10 Dec 2026.** Repository `malenezi/makanna-mvp`, private, personal account; ownership transfer to a Client organization can be arranged later if required | Week 1 | MS-0 push, CI | §11.2 |
| D-02 | **Deferred (10 Dec 2026)** until the implementing company is contracted. No provider is selected; the implementing company finalizes hosting with us (doc 23 §12) | At contracting | In-Kingdom staging, UAT, production (not development) | §11.2, AS-03 |
| D-03 | SMS provider and sender ID registration started | Week 3 (registration), week 22 (live) | Real OTP (T-10-02) | §11.2 |
| D-04 | Legal opinion on operating model and licensing | Request week 1; before go-live | Production defaults for OD-01, OD-21, OD-22 only (non-blocking) | pilot guidance |
| D-05 | Penetration-test firm approved and contracted | Week 28 | T-11-11 | §7 |
| D-08 | DPIA approved before real personal data | Before any real-data use (outside this stage) | Real-data operation only | §7, §11.2 |
| D-10 | Logo variants L-1…L-7 from the Client's designer | Week 8 (before landing and shell polish) | Production-quality logo use | doc 20 §7 |

## 10. First development milestone proposed for approval

**MS-0 · Foundation and development environment (weeks 1–3). Authorized 10 Dec 2026.** It needs no open product decision, delivers the base every other task uses, and applies the approved Direction A tokens from day one. Scope, acceptance and DoD are in §3. In parallel and without code, MS-1 documentation tasks start (T-00-02 … T-00-10), including the request for the legal opinion.

D-01 is closed: the repository is `malenezi/makanna-mvp` (private), approved by Prof. Mamdouh on 10 Dec 2026. A sanitized public copy, `malenezi/makanna-mvp-public`, was published on 11 Dec 2026 for sharing progress; the private repository stays authoritative (doc 14 §4). No secrets, credentials or sensitive information are committed.

## 11. Deferred contractual deliverables (scope deviations for Gate 1)

Instruction of 10 Dec 2026: no real human participants during the current stage. Three RFP deliverables depend on people. They are **not removed**. Each is delivered in a substitute form now, and the original stays on record as a **proposed scope deviation** that the Client accepts, defers or reinstates in writing at Gate 1. No external human participation is a development dependency.

| ID | Contractual deliverable (RFP) | Kind of human activity | Substitute delivered in this stage | Implications | Formal acceptance required at Gate 1 |
|---|---|---|---|---|---|
| CF-12 | Usability testing of the clickable prototype with ≥ 5 representative users per primary journey before design sign-off (§8) | Real-user usability testing | AI-assisted heuristic and accessibility reviews, persona walkthroughs (incl. low-literacy and screen-reader cards), automated E2E, RTL and adversarial checks; rounds R1, R2, R3 (doc 22) | Design sign-off rests on simulated evidence; adoption and comprehension problems that only real users reveal may surface after launch (R-06) | Client states in writing whether CF-12 is (a) accepted as a permanent deviation, (b) deferred to a named later phase with a date, or (c) reinstated, with the change to schedule and cost recorded |
| CF-13 | Reference dataset of graded profiles prepared with the Client's labelling experts, weeks 4–11 (§5.3) | Expert grading of the test dataset | Synthetic reference dataset with a documented grading rubric; grades from rubric rules and AI-assisted grading; spot checks by the technical partner; reproducible evaluation harness | Gate 2 metrics measure quality on synthetic data only and do not prove real-world matching quality; thresholds must be set on that basis (R-04) | Client accepts the rubric, the synthetic basis of Gate 2 thresholds and the stated limitation, and chooses accept, defer (with date) or reinstate |
| CF-14 | UAT sign-off with Client users before go-live (Gate 3) | Human user acceptance testing | Automated scenario-based acceptance suite in the UAT environment on synthetic data, acceptance log, and a Client review of the evidence pack (MS-9, T-11-13) | Acceptance proves the specified scenarios pass, not that Client staff find the system usable in daily work | Client accepts evidence-pack review as the Gate 3 acceptance method, or schedules human UAT in a later phase |

Tracking: each row stays in doc 01 §7 (CF-12…CF-14), in the Gate 1 decision pack (T-00-10), in every weekly report (T-11-14) and in the milestone evidence packs until the Client records a decision. Nothing in the code or plan assumes the outcome.

## 12. Infrastructure and deployment responsibilities for contracting

Decided 10 Dec 2026: cloud provider selection, infrastructure provisioning, security configuration and deployment are **implementing-company responsibilities**, finalized with us against our security, regulatory and data residency requirements. Requirements, responsibility split and the portability rules the code follows are in doc 23 §12. Until then development continues on local, CI and portable staging environments with synthetic data. No cloud account is opened.
