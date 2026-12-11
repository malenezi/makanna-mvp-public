# 16 · Open Decisions: UX Impact and Provisional Assumptions

Status: Phase 2 draft v0.1, 10 Dec 2026. Covers OD-01…OD-20 (doc 01 §11), OD-21…OD-24 (raised in doc 15 §4) and OD-25…OD-26 (raised in doc 18 §8).

**Rule for this phase.** No open decision is closed here. Each gets a *provisional UX assumption* that the prototype uses, written so it can be reversed by configuration or copy change, not by redesign. Every provisional assumption is marked in the prototype with the decision ID in the reviewer notes, and is listed in the prototype's "assumptions" panel.

## 1. Classification scheme

**UX impact**
- **High**: changes navigation, who sees what, a role's main task, or the trust story. Getting it wrong means redesign.
- **Medium**: changes a screen's content, a component, or a flow step. Getting it wrong means rework of one or two screens.
- **Low**: changes a value, label or format. Getting it wrong means a configuration or string change.

**Resolve by**
- **Gate D (before implementation of the affected module)**: the decision fixes data shape, permissions or the state machine; building before it creates rework in backend and frontend.
- **Gate U (before UAT)**: the experience works under the provisional assumption, but acceptance tests need the final value.
- **Later**: does not block the MVP; design leaves a hook.

**Design strategy**
- **Configure**: build the variability in; the decision only sets a value.
- **Assume**: build one variant now; the other variant is a known, bounded change.
- **Hook**: do not build; leave space in data model and IA.

## 2. Classification table

| ID | Decision | Owner (register) | UX impact | Resolve by | Strategy | Provisional UX assumption used in the prototype | Reversal cost if wrong |
|---|---|---|---|---|---|---|---|
| OD-01 | Who reviews: platform specialist, establishment specialist, or both | Client + legal opinion (قر-25, قر-6) | **High** | **Gate D** (permissions, M07) | Configure | Reviewer is a *permission* assignable to a platform specialist or to an establishment's designated specialist, per job family and per establishment. Prototype shows the **platform specialist** variant as default, with the establishment-reviewer variant as a second walkthrough (doc 19) | Low if configurable from day one; high if hard-coded |
| OD-02 | Default display cap (proposed 4); reviewer list longer than employer list? | Client (قر-24) | Medium | Gate U | Configure | Reviewer sees all candidates above threshold (paged); employer sees up to the cap, default **4**, configurable 3–10 | Config value |
| OD-03 | Final status set and transition permissions | Client (قر-26) | **High** | **Gate D** (M08 state machine) | Assume | RFP's 8 statuses are the state machine; TR nuances become reason codes and attributes (doc 18). Transition permissions per doc 18 §4 | Medium: state machine is data-driven, labels are strings |
| OD-04 | Indicator definitions (six baseline + optional time-to-fill, time-to-join) | Client (A1) | Medium | Gate U | Configure | Six RFP indicators; two optional tiles hidden by default | Low |
| OD-05 | Model hosting and cost cap | Client, Gate 1 | Low (UX) | Gate D for AI service only | Configure | **The UI never names a model or provider.** "Model version" shows an internal identifier on admin screens only. Cost cap appears as an admin setting with no default value | None for UX |
| OD-06 | Skills taxonomy for priority families | Client, week 3 (A2) | Medium | Gate D for extraction; Gate U for UI | Configure | UI shows skills as labels with an optional "taxonomy version" chip on admin and reviewer screens. No taxonomy name in seeker or employer UI. Taxonomy is a versioned reference dataset | Low |
| OD-07 | Per-family quality threshold; groups for exposure-gap metric | Client + evaluation | Low | Gate U | Configure | Threshold is an admin setting per job family; reviewers see "below threshold" candidates in a collapsed section, never hidden | Low |
| OD-08 | Retention periods, data classification | Client + DPIA (قر-17) | Medium | Gate D (data model), Gate U (copy) | Configure | Consent and privacy screens show retention as a variable ("نحتفظ ببياناتك {مدة}"); seeker data page lists retention per category | Low |
| OD-09 | Palette and typeface: **resolved 10 Dec 2026, Direction A** | Prof. Mamdouh (قر-27 sign-off if required) | Medium (perception), Low (build) | Resolved | Configure | Direction A applied (doc 10 v0.2). All colour and type are tokens; switching direction is a token file change | Low |
| OD-10 | Seeker browsing and direct apply | Client + legal (pilot guidance) | **High** | Later (off for MVP) | Hook | **Off.** No vacancy browsing, no apply button. Seeker sees only nominations shared with them | High if turned on (new screens, new statuses Draft/Submitted) |
| OD-11 | Appeal / objection path | Client (CR) | Medium | Later | Hook | Not built. Seeker and employer screens show a "contact us about this decision" link to a support request (C10 already in scope) | Medium |
| OD-12 | Scoring-config rollback and named approver | Client | Low | Gate U | Assume | Config has versions; admin can view history. Rollback = publish a previous version as new (four-eyes optional, off) | Low |
| OD-13 | Reference dataset size | Client, Gate 1 | None (UX) | Gate 1 | — | Not a UX concern | — |
| OD-14 | Who confirms joining | Client (قر-26) | Medium | **Gate D** (M08) | Assume | Employer records joined / did not join / postponed with date; seeker is asked to confirm; disagreement opens a reviewer task (doc 18 §5). Seeker confirmation can be turned off by configuration | Low |
| OD-15 | **Provisional baseline accepted 10 Dec 2026 (doc 19 §10); configurable; Client confirms at Gate 1.** Employer sub-roles (authorized delegate, HR officer) | Client (قر-25) | **High** | **Gate D** (permissions) | Configure | Two employer permission sets: **delegate** (المفوَّض: users, establishment profile, all vacancies) and **HR officer** (vacancies assigned to them). Optional third: **establishment specialist** (reviewer permission, only under model A) | Low if permission-based |
| OD-16 | Fit shown as categories or number | Client | **High** (trust) | Gate U | Configure | Employers see **categories** (عالٍ / جيد / متوسط) plus component bars; reviewers see categories and the numeric score; seekers see neither | Low |
| OD-17 | Hijri display: per user or global | Client | Low | Gate U | Configure | Per-user setting, default Gregorian with Hijri shown on hover/secondary line in Arabic | Low |
| OD-18 | Seeker sees "matched (pending review)" | Client | Medium | Gate U | Configure | **No.** Seekers see nominations only from *Approved & shared*. Rationale: no expectations from unreviewed AI output (BR-01 spirit) | Low |
| OD-19 | Reviewers see identity before approval | Client + DPIA | Medium | Gate D (API projection) | Configure | Reviewers see **masked identity** (initials, city, no name/contact) until approval; full profile after sharing, per need-to-know. Toggle per tenant | Low |
| OD-20 | Latin or Arabic-Indic digits | Client | Low | Gate U | Configure | Latin digits default; per-user setting | Low |
| OD-21 | Seeker acquisition: invited by platform, establishment or both | Client (03 §60) | **High** | **Gate D** (invitation module, consent text) | Configure | Both invitation sources supported; the invitation records the inviter. Prototype shows a platform invitation and an establishment invitation | Medium |
| OD-22 | Candidate pool scope: platform-wide or per establishment | Client + legal (قر-6) | **High** | **Gate D** (data access, matching scope) | Configure | Default **platform-wide pool** with consent per sharing; model-A tenants can be set to **own-pool only**. Seeker consent copy changes by mode | Medium |
| OD-23 | Review service level shown to employers | Client (00 §148.4) | Medium | Gate U | Configure | Employer sees "expected shortlist within {n} working days" only when an SLA is configured; prototype uses 2 | Low |
| OD-24 | Joining dispute and "postponed" handling | Client (قر-26) | Medium | Gate D with OD-14 | Assume | See doc 18 §5 | Low |
| OD-25 | Employer may request an additional list | Client (قر-26) | Medium | Week 26 | **Open, no default** | Not built until decided; options and implications in doc 18 §9 | Low |
| OD-26 | Effect of accepting one offer on other nominations | Client (قر-26) | Low | Week 21 | **Open, no default** | No cross-nomination behaviour built until decided; options in doc 18 §9 | Low |

## 3. What must be resolved before implementation (Gate D)

**All 26 decisions stay in the register.** Nine product decisions must be resolved before the module that depends on them is built. Two more (OD-05, OD-06) are contractual **Gate 1** decisions (RFP §2) that block the AI service; they are listed separately so the nine stay focused on product, legal and governance questions.

Priority is set by implication type, in this order: **legal → data governance → architectural → operational**. A decision with legal implications cannot be closed by the delivery team alone.

### 3.1 The nine Gate D decisions

| Priority | ID | Decision | Legal | Data governance | Architectural | Operational | Needed by (latest) | Blocks (tasks) | Owner / input |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **OD-01** | Who reviews: platform specialist, establishment specialist, or both | ● regulatory review pending | ● who accesses pre-approval data | ● permission model, RLS | ● review capacity, SLA | Week 9 (before review module, MS-4) | T-06-04, T-06-05, T-06-14, T-07-14…16, T-09-04 | Client after legal opinion (قر-25, قر-6) |
| 2 | **OD-22** | Candidate pool scope: platform-wide or per establishment | ● regulatory review pending | ● controller vs processor; consent scope | ● matching scope, data partitioning | ○ | Week 9 | T-06-01, T-06-14, T-07-16 (add from pool), T-04-06 consent texts | Client after legal opinion (قر-6), DPIA |
| 3 | **OD-21** | Seeker acquisition: invited by platform, establishment or both | ● open-registration constraint | ● consent text names the inviter | ○ invitation source field (built either way) | ● onboarding and pilot recruitment | Week 6 (before invitations go beyond test users) | T-03-10, T-07-01, T-04-06 | Client after legal opinion |
| 4 | **OD-08** | Retention periods and data classification | ● PDPL | ● | ● retention metadata in schema | ○ | Week 6 for schema; final values by week 30 (DPIA) | T-04-07, T-04-08, T-04-12, T-04-13 | Client DPO, DPIA (قر-17) |
| 5 | **OD-19** | Reviewers see identity before approval, or masked | ○ | ● data minimization | ● API projections differ | ○ reviewer efficiency | Week 9 | T-06-04, T-06-05, T-07-15 | Client + DPIA |
| 6 | **OD-15** (provisional baseline accepted, doc 19 §10) | Employer sub-roles (delegate, HR officer, establishment specialist) | ○ | ● who sees which vacancy | ● permission matrix | ● establishment onboarding | Week 5 (before identity module) | T-03-06, T-03-08, T-03-10, T-07-13 | Client (قر-25) |
| 7 | **OD-03** | Final status set and transition permissions | ○ | ○ | ● state machine | ● outcome reporting | Week 9 | T-06-08 … T-06-10, T-08-01 | Client (قر-26) |
| 8 | **OD-14** | Who confirms joining | ○ | ○ | ○ (configurable step) | ● outcome credibility | Week 10 | T-06-10, T-06-15, T-07-06, T-07-12 | Client (قر-26) |
| 9 | **OD-24** | Joining dispute routing and "postponed" handling | ○ | ○ | ○ | ● reviewer workload | Week 10 | T-06-15 | Client (قر-26) |

● = significant implication · ○ = minor or none.

**Legal opinion (instruction of 10 Dec 2026).** OD-01, OD-21 and OD-22 depend on the legal opinion. It does **not** block development: the affected modules are built with every option as configuration and exercised in tests; only enabling a default for real users waits for it (doc 19 §9).

**If a decision is late.** The module is built with every option available as configuration and **no default switched on in any environment that real users can reach**. The setting is visible in the admin console as "not decided" and blocks the affected feature from being enabled. No assumption enters the implementation silently: each provisional value is recorded in the decision log (T-00-01) with the date it was used and who approved its use for testing.

### 3.2 Gate 1 decisions that block the AI service

| ID | Decision | Needed by | Blocks |
|---|---|---|---|
| OD-05 | Model hosting option and cost cap per match / month | Gate 1 (week 5) | T-05-02 provider adapter, T-05-12, cost caps in T-09-07 |
| OD-06 | Taxonomy for priority job families | Week 3 (RFP §11.2) | T-04-03 import, T-05-05 mapping |
| OD-13 | Reference dataset size | Gate 1 (week 5) | T-00-04, T-05-10 frozen-set procedure |

### 3.3 Decisions that can wait (Gate U or later)

OD-02, OD-04, OD-07, OD-10, OD-11, OD-12, OD-16, OD-17, OD-18, OD-20, OD-23, OD-25, OD-26 (OD-09 resolved). The decision-resolution pack and calendar are in doc 21 §4.

## 4. What must be resolved before UAT (Gate U)

OD-02, OD-04, OD-07, OD-12, OD-16, OD-17, OD-18, OD-20, OD-23, OD-25, OD-26. All are configured values or copy. The prototype uses the provisional values above.

## 5. Deferred with hooks

OD-10 (seeker browsing), OD-11 (appeal path), OD-13 (evaluation only).

## 6. How provisional assumptions appear in the deliverables

- Doc 17–20 and the prototype mark assumption-dependent elements with `⟨OD-xx⟩`.
- The prototype has an **Assumptions** panel listing every OD it depends on and the value used.
- No copy in the prototype states a provisional value as a promise (for example, "within 2 working days" appears only as "عادةً خلال يومي عمل ⟨OD-23⟩").
