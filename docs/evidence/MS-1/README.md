# MS-1 evidence pack · Discovery, decisions and Gate 1 evidence

Status: prepared 10 Dec 2026 for Prof. Mamdouh's review. **MS-1 is not closed:** the build and documentation work is done, but two acceptance criteria depend on decisions by the Client and Prof. Mamdouh (§1). All data is synthetic. No cloud account was opened.

## 1. Acceptance criteria (doc 21, MS-1)

| Criterion | Status | Evidence |
|---|---|---|
| Client approves the scope document (week 3) | **Pending: Client** | `docs/requirements/scope.md` v0.1, approval table shows Client "Pending" and technical partner "Pending review" |
| Gate 1 signed and recorded: ADRs Accepted or Rejected, thresholds frozen, cost cap set, hosting option chosen | **Pending: Client and Prof. Mamdouh** | Options and implications in `docs/decisions/pack.md` §3; register in `docs/governance/DECISION_LOG.md` (Gate 1 categories A–D). Preliminary benchmark: `docs/ai/model-benchmark-report.md` (T-05-12, In Review) |
| R1: every screen reviewed against the rubric | **Met** | `docs/ux/usability-report.md`; `docs/evidence/ux/R1/rubric.md` (68 captures, 33 screens × ar/en + mobile) |
| R1: persona walkthroughs of the core journeys in Arabic and English | **Met** | `docs/evidence/ux/R1/persona-walkthroughs.md` (six journeys) |
| R1: no open severity-1 finding | **Met** | 11 findings: 0 severity-1; F-01, F-02, F-05, F-11 fixed; the rest planned or backlog with owners. Open severity-2 finding F-03 (EM-06 skill lists read-only) is tracked to MS-4 in T-07-10 (doc 14 §4) |
| Prototype passes automated RTL and AA checks | **Met** | e2e: 50 states, 0 axe WCAG 2.1 AA violations, `dir` checked on every state; RTL lint 0 physical properties; CI `web-e2e`, `ui` and Node jobs green |

Real-user validation of the prototype (the objective says "validated with users") is replaced by simulated validation under deviation **CF-12**: deferred, not removed, formal acceptance at Gate 1.

## 2. Deliverables

| Deliverable | Task | Where | State |
|---|---|---|---|
| Requirements specification, user stories, scope document | T-00-09 | `docs/requirements/scope.md`, `user-stories.md` (every C-requirement covered, script-checked) | Draft, awaiting Client approval |
| Threat model | T-00-02 | `docs/security/threat-model.md` (STRIDE per container, TB-1…TB-8, OWASP LLM 2025, each threat linked to a task) | Draft, In Review |
| Data-flow and residency map | T-00-03 | `docs/security/data-flow-residency.md` (F-1…F-19, no out-of-Kingdom path) | Draft, In Review |
| Privacy pack: RoPA, DPIA input, breach procedure, consent texts | T-00-08 | `docs/privacy/` | Draft, In Review; legal basis and retention are placeholders (OD-08) |
| Evaluation plan and annotation guidelines | T-00-04 | `docs/ai/evaluation-plan.md`, `annotation-guidelines.md` | Draft, In Review |
| Analytics event plan | T-00-05 | `docs/product/analytics-events.md` | Draft, In Review |
| Model benchmark plan | T-00-06 | `docs/ai/model-benchmark-plan.md` | Draft, In Review |
| Preliminary benchmark results | T-05-12 | `docs/ai/model-benchmark-report.md` | In Review: embeddings and small LLMs measured on synthetic data; cost per match and 7B-class models open |
| Taxonomy assessment (OD-06 recommendation) | T-00-07 | `docs/product/taxonomy-assessment.md` | Draft, In Review |
| Decision-resolution pack and legal questions | T-00-10 | `docs/decisions/pack.md` (15 decisions, 10 legal questions, proposed OD-27 and OD-28) | Draft; legal questions not yet sent |
| Component library in Storybook (ar/en) | T-02-04…T-02-08 | `packages/ui` | T-02-05…T-02-08 Completed; T-02-04 In Review (§3) |
| App shell and system states | T-02-09 | `packages/ui` Shell, `apps/web` role layouts | Completed |
| Clickable coded prototype | T-02-11 | `/[locale]/prototype` | Completed |
| R1 report | T-02-12 | `docs/ux/usability-report.md`, `docs/evidence/ux/R1/` | Completed |
| Synthetic reference dataset with grading rubric (CF-13 substitute) | T-00-04, T-01-09 | Rubric and grading procedure done; dataset generation continues under T-01-09 (seeker generator only so far) | Partial |
| Cloud deferral and handover requirements | — | doc 23 §12, Gate 1 register category D | Recorded |

## 3. Task status (doc 13, updated in the same commit)

| Task | Status | Note |
|---|---|---|
| T-02-05 feedback | Completed | Focus-management test; reduced-motion rules |
| T-02-06 data display | Completed | Numeric cells LTR-isolated; directional glyphs mirrored |
| T-02-07 domain components | Completed | Disclaimer has no dismiss control; reason card isolates spans |
| T-02-08 Storybook, a11y, visual regression | Completed | 46 visual + axe tests in CI, ar and en |
| T-02-09 app shell | Completed | Status corrected from "Done" to the register's vocabulary |
| T-02-11 prototype | Completed | Six journeys clickable; banner on every screen |
| T-02-12 R1 | Completed | See §1 |
| T-02-04 primitives | **In Review** | Seven states covered: 5 state stories and 54 hover/focus/active captures, ar and en; n/a-by-design list awaits acceptance (`component-states.md`) |
| T-00-02…T-00-08 | In Review | Drafts meet their written criteria; awaiting your review |
| T-00-09 | In Review | Client approval |
| T-00-10 | In Review | Legal questions to be sent (outward action for you or the Client) |
| T-05-12 | Blocked | Model access |

MS-0 items that were partial stay In Progress: T-01-01 (branch protection, D-11), T-01-03, T-01-04, T-01-06, T-01-08, T-01-09, T-02-02, T-02-03, T-02-10, T-02-13. The register now uses the standard statuses for MS-0 too ("Done" became Completed with an evidence line; "Partial" became In Progress).

## 4. Decisions requiring Prof. Mamdouh

Status on 10 Dec 2026 (evening):

1. **T-05-12 model access**: option (a) approved by Prof. Mamdouh on 10 Dec 2026 (small open models on GitHub Actions runners, synthetic data only). Benchmark implemented; see `docs/ai/model-benchmark-report.md` once merged.
2. **Review of the In Review drafts** (T-00-02…T-00-10): review package `docs/reviews/discovery-review-package.md`. Tasks stay In Review until review and acceptance evidence is recorded.
3. **Legal questions and scope document**: consolidated into one Client review package, held for Prof. Mamdouh's review and transmission. Nothing has been sent.
4. **Gate 1 items**: still pending. Decision register `docs/governance/GATE1_DECISION_REGISTER.md` (OD-05, OD-06, OD-07, OD-13, ADRs, CF-12/13/14, OD-27, OD-28). Nothing for OD-27 or OD-28 is implemented.
5. **PR #8 (develop → main)**: reviewed and merged on 10 Dec 2026.

## 5. Test results (verified 11 Dec 2026, `develop` at `b250e06`)

| Suite | Result |
|---|---|
| `packages/ui` vitest + vitest-axe | 69 pass |
| Storybook Playwright visual + axe (ar/en) | 80 pass (stories plus hover, focus and active captures) |
| `apps/web` vitest | 4 pass |
| `apps/ai-service` pytest (ruff, mypy strict) | 16 pass |
| `apps/web` Playwright e2e (prototype, ar + en + mobile) | 3 pass; 50 states; 0 axe violations |
| Typecheck, lint, build (turbo, web/ui/i18n) | Pass |
| `lint:root` (Prettier, RTL lint, synthetic-fixture scan) | Pass |
| `deps:check` (module boundaries) | No violations |
| CI on every merged MS-1 commit (Node, ui, web-e2e, Python, Integration, Security, CodeQL) | Green; see PRs #10–#17 |

## 6. Rules respected

Synthetic data only; no secrets committed (gitleaks and secret scan in CI); no behaviour for OD-25, OD-26, OD-27 or OD-28; reviewer model and AI provider configurable; no cloud account or provisioning; no external participants; private initiative, with no government logos or endorsement; `main` untouched except through PR #8.
