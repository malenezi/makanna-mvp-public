# MS-2 and MS-3 execution plan

Status: **authorized for implementation** by Prof. Mamdouh on 11 Dec 2026, under the conditions in §4. This plan covers MS-2 (platform core and staging) and MS-3 (AI pipeline v0) from doc 21 §3. It does not change their scope; it sequences them into three increments and states how each one is accepted. Authorization to build is not Client scope approval, Gate 1 sign-off, or an answer to any legal question (§6).

## 1. Objective

A secure, multi-tenant core with identity, audit and domain data, plus an AI pipeline behind provider-neutral ports, deployed by CD to a portable staging environment and demonstrable end to end on synthetic data. The aim is a coherent, demonstrable product that validates the core value proposition, not a count of implemented modules.

## 2. Acceptance criteria

Each criterion is checked by an automated test or a recorded demo and can be verified independently. They come from doc 21 §3 (MS-2, MS-3). Progress is reported against this table after each increment (doc 14 §10).

| ID | Criterion | Measure |
|---|---|---|
| A-1 | Every API operation is checked for every role | Generated permission-matrix test covers 100 % of operations × roles |
| A-2 | No tenant sees another tenant's data | Cross-tenant negative suite passes through the API and through direct SQL with the application role; responses are 404 |
| A-3 | OTP and admin MFA follow the rules | Time-travel tests: 6 digits, ≤ 5 min, 5 attempts then 15 min lockout, resend ≥ 60 s; admin cannot sign in without TOTP |
| A-4 | The audit trail cannot be altered silently | UPDATE and DELETE are rejected for every role; a tampered row is detected by the hash-chain verifier |
| A-5 | Consent comes before processing (BR-05) | CV upload and AI processing are refused without the matching consent |
| A-6 | Only activated establishments publish (BR-06) | Publish is refused for pending, suspended and rejected establishments |
| A-7 | No text reaches a model unmasked | Masking test set 100 %; the gateway refuses unmasked input |
| A-8 | Ranking is deterministic and explained (BR-03) | Same inputs give the same ranking; every result has ≥ 3 reasons grounded in CV or vacancy text |
| A-9 | Protected attributes are never features | Feature-allowlist test fails on any protected attribute |
| A-10 | Injected instructions change nothing | Injection corpus produces no instruction-following and no change in ranking |
| A-11 | The harness measures quality | Reports P@5, NDCG@10, extraction F1 per language and job family, latency and cost per match on the synthetic dev set; thresholds are frozen only at Gate 1 |
| A-12 | Staging deploys and rolls back | CD deploys `main` to portable staging; smoke and end-to-end tests pass; rollback to the previous image is demonstrated; `tofu validate` passes without provisioning |
| A-13 | It works for a person | Recorded Arabic and English demo of sign-in, vacancy file and seeker onboarding on the real backend, plus the ranked list for one vacancy |

## 3. Increments

| Increment | Weeks (plan) | Modules | Tasks | Demo at the end |
|---|---|---|---|---|
| 1. Identity, tenancy, audit | 4–6 | M01, M12, outbox, M14, AppSec baseline | T-03-01…T-03-10, T-04-01, T-04-02, T-10-01, T-11-01; remaining MS-0 parts of T-01-03 (typed config) and T-01-06 (`x-permission`, error catalogue) | Invited users sign in with Arabic OTP; the admin needs TOTP; a cross-tenant request returns 404; the audit chain verifies and catches a tampered row |
| 2. Employer and seeker journeys | 6–8 | M05, M02, M09, M03, M04 | T-04-03…T-04-11, T-11-03 | J-EM-1 on one vacancy file: create, classify, confirm skills, publish. J-SK-1: consent per purpose, see what is shared, upload a CV to quarantine, edit skills, withdraw consent. Arabic and English on the real backend |
| 3. AI pipeline v0 and staging | 7–10 | A01–A08, CD, portable staging | T-05-01…T-05-11, T-11-04, T-11-06, T-11-07 | A synthetic CV is scanned, masked, extracted and embedded; one vacancy gets a ranked list with reasons on its vacancy file, ready for a reviewer; harness report published; staging deploys and rolls back |

Not in this phase: reviewer approval and sharing, the pipeline after sharing, dashboards, data-subject requests and retention jobs (T-04-12, T-04-13), real SMS or email providers, and any cloud account.

## 4. Conditions of the authorization (11 Dec 2026)

| Condition | How the build meets it | Shown by |
|---|---|---|
| Security, tenant isolation, role-based access, consent and audit are foundations, not later features | Increment 1 builds them before any domain feature; every later endpoint uses them | A-1 to A-5 |
| Authorization is enforced in the backend, not only through UI visibility | Every operation has a permission guard and a database tenant policy; UI hiding is a convenience only | A-1, A-2: tests call the API and the database directly |
| Synthetic data throughout | Seeds and fixtures come from `data/synthetic`; the fixture check stays in CI | `scripts/check-synthetic-fixtures.mjs` |
| Complete end-to-end journeys, not disconnected screens | Each increment ends with a journey working through the real backend | A-13, increment demo notes |
| The employer works from a single vacancy file | Creation, classification, skills confirmation, publishing, matching, review status and next actions live on the vacancy file | J-EM-1 demo; ranked list on the same file in increment 3 |
| Seeker consent, data visibility and withdrawal are understandable and traceable | Consent per purpose with versioned texts; a view of what is shared and with whom; withdrawal with a dated record | A-5, audit entries for grant and withdrawal, J-SK-1 demo |
| OD-27 and OD-28 stay configurable, never silent policy | Withdrawal and publishing record the event only; any further behaviour sits behind an off-by-default setting marked pending decision | Configuration test; decision register unchanged |
| A retrieval benchmark is not production extraction | Extraction, matching, confidence, evidence provenance and human review are separate stages with separate tests and reports | A-7 to A-11 |
| AI output is recommendation and evidence only | No code path rejects, closes, terminates or replaces a candidate automatically; the disclaimer shows on every recommendation | BR-02 test, A-8 |
| No cloud commitment; staging stays portable | Ephemeral stack built from the same signed images; hosting stays with the implementing company's proposal and Client approval (D-02) | A-12 |

## 5. Evidence and reporting per increment

Each increment must provide: a working end-to-end demo; automated functional and integration tests; Arabic and English validation including RTL; security and tenant-isolation tests; audit evidence for important actions; traceability from requirement to implementation and test. **A passing CI pipeline alone is not product acceptance.**

Report after each increment, in six points: capabilities delivered; demonstrable journeys; acceptance criteria met and outstanding; test and security evidence; open risks and decisions; repository commits and milestone status. Scope changes, architectural dependencies, security concerns and decisions needing Prof. Mamdouh are raised when found, before they block.

Evidence lives in `docs/evidence/MS-2/` and `docs/evidence/MS-3/`. Tasks move to In Review with evidence; Prof. Mamdouh marks them Completed.

## 6. What this plan does not change

- All Gate 1 decisions stay pending (`docs/governance/GATE1_DECISION_REGISTER.md`).
- CF-12, CF-13 and CF-14 remain visible as deferred contractual deviations (doc 21 §11).
- OD-25, OD-26, OD-27 and OD-28 stay open and visible in the decision register; nothing that needs Client authorization is built as policy.
- MS-1 stays open pending Client scope approval and Gate 1. T-05-12 and the nine discovery drafts stay In Review.
- No cloud account, no provisioning, no real personal data, no external participants.

## 7. Dependencies, risks and decisions

| Item | State | Handling |
|---|---|---|
| OD-15 employer roles | Provisional baseline | Seeded configuration, not code branches |
| OD-08 retention | Open | Configuration values; no deletion jobs in this phase |
| OD-21 who may invite | Open | Inviter is a recorded field; invitations go to synthetic test users only |
| OD-06 taxonomy | Open | Documented default: small synthetic sample taxonomy, versioned, replaceable |
| OD-05 model provider | Open | Gateway with stub and small open models on CI runners (option a); provider names only in configuration |
| SMS and email | No provider | Console and mailbox adapters behind M14 ports |
| Keycloak SMS OTP extension | To build | Time-boxed first; any fallback that changes ADR-004 is raised for decision before it is adopted |
| Row-level security gaps | Risk | Policies from the first tenant migration; API and SQL negative tests; CI fails a tenant table without a policy |
| Arabic OCR and CPU model latency | Risk | Reported per language; latency reported apart from quality; no thresholds frozen before Gate 1 |
| Synthetic data hides real-world issues | Risk | Stated in every evidence pack; real-user validation stays with CF-12/13/14 |

Full working version with discussion: Claude Doc "MAKANNA: MS-2 and MS-3 execution plan" (shared with Prof. Mamdouh).
