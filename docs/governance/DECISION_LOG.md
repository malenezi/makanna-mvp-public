# Decision log (T-00-01)

Single register of the 26 open product decisions. Source of truth for wording: doc 01 §6 and doc 16. Update this log in the same pull request that records a decision, with the date, who decided and the evidence.

Rule: open decisions are never hard-coded. Code reads the provisional value from configuration (doc 16). OD-25 and OD-26 have no default and no implemented behaviour.

| ID | Decision | Owner | Gate | Status | Decided (date, by, evidence) |
|---|---|---|---|---|---|
| OD-01 | Who performs review in operation: platform specialist or establishment specialist? (Architecture supports both.) | Client + legal opinion (قر-25, قر-6) | Gate D (permissions, M07) | Open; provisional value as configuration (doc 16) | — |
| OD-02 | Default maximum shortlist size shown (proposed 4); is the reviewer list longer than the employer list? | Client (قر-24) | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-03 | Final pipeline status set and transition permissions (see CF-01) | Client (قر-26) | Gate D (M08 state machine) | Open; provisional value as configuration (doc 16) | — |
| OD-04 | Indicator definitions (six baseline) | Client (A1) | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-05 | Model-hosting option A or B; cost cap per match and per month | Client, Gate 1 | Gate D for AI service only | Open; provisional value as configuration (doc 16) | — |
| OD-06 | Taxonomy selection for priority job families | Client, week 3 (A2) | Gate D for extraction; Gate U for UI | Open; provisional value as configuration (doc 16) | — |
| OD-07 | Per-job-family minimum quality threshold; groups for exposure-gap metric | Client + evaluation | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-08 | Retention periods and data classification scheme | Client + DPIA (قر-17) | Gate D (data model), Gate U (copy) | Open; provisional value as configuration (doc 16) | — |
| OD-09 | ~~Final brand palette and Arabic typeface~~ Resolved 10 Dec 2026: Direction A (logo-derived palette, IBM Plex Sans Arabic), approved by Prof. Mamdouh. Outstanding: logo variants L- | Prof. Mamdouh (قر-27 sign-off if required) | Resolved | Resolved | — |
| OD-10 | Whether seekers may browse vacancies and apply directly (regulatory exposure; currently off) | Client + legal (pilot guidance) | Later (off for MVP) | Open; provisional value as configuration (doc 16) | — |
| OD-11 | Objection/appeal path for seekers and establishments | Client (CR) | Later | Open; provisional value as configuration (doc 16) | — |
| OD-12 | Scoring-configuration rollback and named approver | Client | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-13 | Reference dataset size for Gate 1 (RFP 40×20 vs TR 50 jobs + 200 CVs) | Client, Gate 1 | Gate 1 | Open; provisional value as configuration (doc 16) | — |
| OD-14 | Who confirms joining: employer only, or employer then seeker? | Client (قر-26) | Gate D (M08) | Open; provisional value as configuration (doc 16) | — |
| OD-15 | Accepted by Prof. Mamdouh on 10 Dec 2026 as the provisional baseline (doc 19 §10): delegate + HR officer roles, optional establishment-specialist permission; configurable, Client c | Client (قر-25) | Gate D (permissions) | Provisional baseline accepted (10 Dec 2026); Client confirms at Gate 1 | — |
| OD-16 | Display of fit to employers as categories (high/good/medium) vs numeric score | Client | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-17 | Hijri date display: per-user setting or global toggle | Client | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-18 | Do seekers see nominations in *Matched (pending review)*, or only from *Approved & shared*? (Default: only from approval.) | Client | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-19 | Should reviewers see candidate identifiers before approval, or masked profiles (privacy enhancement)? | Client + DPIA | Gate D (API projection) | Open; provisional value as configuration (doc 16) | — |
| OD-20 | Digits in UI: Latin (0–9, default) or Arabic-Indic | Client | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-21 | Seeker acquisition: invited by the platform, by establishments, or both (Phase 2, doc 15) | Client (03 §60) | Gate D (invitation module, consent text) | Open; provisional value as configuration (doc 16) | — |
| OD-22 | Candidate pool scope: platform-wide or each establishment's own candidates (operating model A) | Client + legal (قر-6) | Gate D (data access, matching scope) | Open; provisional value as configuration (doc 16) | — |
| OD-23 | Review service level shown to employers (proposed 2 working days) | Client (00 §148.4) | Gate U | Open; provisional value as configuration (doc 16) | — |
| OD-24 | Joining dispute routing and "postponed" handling | Client (قر-26) | Gate D with OD-14 | Open; provisional value as configuration (doc 16) | — |
| OD-25 | May an employer request an additional list after the shortlist? (doc 18) | Client (قر-26) | Week 26 | Open, no default; nothing implemented | — |
| OD-26 | Does accepting one offer affect the seeker's other open nominations? (doc 18) | Client (قر-26) | Week 21 | Open, no default; nothing implemented | — |
| OD-27 | Proposed 10 Dec 2026: what happens to a seeker's open nominations after matching consent is withdrawn (`docs/decisions/pack.md`) | Client + legal | Gate D | Proposed, open; no default; nothing implemented | — |
| OD-28 | Proposed 10 Dec 2026 (R1 F-05): may a reviewer publish a shortlist while some candidates have no decision? | Client | Gate U | Proposed, open; prototype allows it with a warning; real build reads it from configuration | — |

## Delivery decisions (not product decisions)

| ID | Decision | Status |
|---|---|---|
| D-01 | Repository | Closed 10 Dec 2026: `malenezi/makanna-mvp`, private, Prof. Mamdouh's personal account. Addendum 11 Dec 2026 (Prof. Mamdouh): public copy `malenezi/makanna-mvp-public`, a sanitized snapshot (one commit per synchronization) for sharing progress; the private repository stays authoritative (doc 14 §4; policy `docs/governance/REPOSITORY_POLICY.md`) |
| D-02 | Cloud provider and provisioning | **Deferred 10 Dec 2026** until the implementing company is contracted. No provider is selected. No account, no provisioning. Quote template (doc 24) on hold. Requirements and responsibilities: doc 23 §12 |
| D-11 | Branch protection on `main`/`develop` | **Pending**: needs GitHub Pro for a private personal repository; revisit later. Interim rule: no force-push, changes through reviewed pull requests with green CI. Prof. Mamdouh (10 Dec 2026): Claude may merge its own feature PRs into `develop` once all CI is green; `main` changes only through a `develop`→`main` PR that Prof. Mamdouh reviews and merges |

## Scope deviations awaiting Gate 1 (doc 21 §11)

| ID | Deliverable | Status |
|---|---|---|
| CF-12 | Real-user usability testing | Deferred, substitute delivered; formal acceptance at Gate 1 |
| CF-13 | Expert grading of the test dataset | Deferred, substitute delivered; formal acceptance at Gate 1 |
| CF-14 | Human UAT | Deferred, substitute delivered; formal acceptance at Gate 1 |

## Gate 1 register (kept current; four categories)

The full decision register for Gate 1 (question, why it matters, recommended option, consequences of each alternative, and whether it must be decided before implementation or can stay configurable) is `docs/governance/GATE1_DECISION_REGISTER.md`. Gate 1 stays pending until the Client and Prof. Mamdouh record their decisions.

### A. Accepted provisionally (by Prof. Mamdouh; the Client may still confirm at Gate 1)

| Item | Accepted | Note |
|---|---|---|
| Blueprint, experience design, implementation plan as working baseline | 10 Dec 2026 | Docs 01–22 |
| Visual Direction A (OD-09) | 10 Dec 2026 | Resolved |
| OD-15 employer roles: delegate, HR officer, optional specialist permission | 10 Dec 2026 | Configurable; Client confirms at Gate 1 |
| Repository `malenezi/makanna-mvp` (D-01) | 10 Dec 2026 | Transfer later if required |
| MS-0 as working foundation | 10 Dec 2026 | Partial tasks stay partial until their criteria are met |

### B. Awaiting confirmation (Client decision, due by Gate 1 unless noted)

| Item | Owner | Due |
|---|---|---|
| Scope document approval (T-00-09) | Client | Week 3 |
| OD-05 model-hosting option and cost cap (AI service) | Client | Gate 1 |
| OD-06 taxonomy for priority job families | Client | Week 3 |
| OD-13 reference dataset approach | Client | Gate 1 |
| OD-07 quality thresholds per job family | Client + evaluation | Gate 1 (frozen) |
| ADR-001…ADR-021 moved to Accepted or Rejected | Technical partner + Client | Gate 1 |
| OD-15 Client confirmation | Client | Week 5 |
| Gate D bundle: OD-01, OD-22, OD-21, OD-08, OD-19, OD-03, OD-14, OD-24 (OD-15 above) | Client (+ legal opinion, non-blocking) | Weeks 5–10 (doc 16 §3.1) |
| OD-25, OD-26 | Client | Open, no default, nothing built |
| Proposed OD-27 (consent withdrawal and open nominations), OD-28 (publishing with undecided candidates) | Client | Gate D / Gate U; nothing built |

### C. Contractual deviations requiring formal acceptance (doc 21 §11)

| ID | Deliverable | Status |
|---|---|---|
| CF-12 | Real-user usability testing | Deferred, not removed; substitute delivered; Gate 1: accept, defer with date, or reinstate |
| CF-13 | Expert grading of the test dataset | Same |
| CF-14 | Human UAT | Same |

### D. Infrastructure decisions deliberately deferred until contracting

| Item | Status | Does not block |
|---|---|---|
| D-02 cloud provider | Deferred | Any development milestone |
| Account ownership and billing (V-7) | Deferred | — |
| In-Kingdom staging, UAT, production provisioning; security configuration; deployment operations | Implementing company, after contracting (doc 23 §12) | Portable staging is used meanwhile |
| D-11 branch protection (GitHub Pro) | Pending governance action | CI keeps running on every push and PR |
