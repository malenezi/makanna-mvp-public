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
| D-12 | MS-2 and MS-3 implementation | **Authorized 11 Dec 2026** (Prof. Mamdouh) in three increments, under conditions: backend-enforced authorization, tenant isolation, consent and audit as foundations; end-to-end journeys; OD-27/OD-28 configurable only; AI as recommendation and evidence only; portable staging, no cloud. Not Client scope approval and not Gate 1 sign-off; MS-1 stays open. Plan and conditions: `docs/evidence/MS-2/execution-plan.md` |
| D-13 | Temporary verification exception: PRs 33–44 merged into `develop` without CI | **Authorized 11 Dec 2026** (Prof. Mamdouh) because GitHub Actions refuses all jobs for account billing, conditional on full review and all local checks passing. CI remains required: the full checks must run on `develop` once billing is restored; no `main` change or public sync until then. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-11.md` |
| D-14 | Temporary verification exception: PRs 45 and 46 merged into `develop` without CI | **Authorized 11 Dec 2026** (Prof. Mamdouh) because GitHub Actions still refuses all jobs for account billing, subject to a final review against stated privacy and ingestion conditions. Separate from D-13. CI, CodeQL, secret scanning and SBOM/licence checks must rerun on `develop` once billing is restored; no `main` change or public sync until then. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-11-b.md` |
| D-15 | Synchronization policy between the private and public repositories | **Decided 11 Dec 2026** (Prof. Mamdouh): sync at each meaningful milestone, at least every two weeks during active development; no commit-by-commit sync; critical security fixes may sync early once reviewed, validated and sanitized; pre-sync checks and a recorded source commit for every sync; local results never described as CI-verified; code under open exceptions D-13 and D-14 held until its checks pass or an explicit release decision. Policy: `docs/governance/REPOSITORY_POLICY.md` §3; log: `docs/governance/SYNC_LOG.md`. PR 47 (governance documentation only) merged into `develop` on 11 Dec 2026 on local checks, authorized by Prof. Mamdouh; CI outstanding as for D-13 and D-14 |
| D-16 | Arabic and English OCR for scanned CVs | **Decided 11 Dec 2026** (Prof. Mamdouh): built late in MS-3, after CV processing (T-06-02), the real ClamAV engine, limits under load and the privacy gaps. Until then scanned PDFs stay `unreadable` with reason `scanned_unsupported`. Needs an in-Kingdom, no-cost engine with a permitted licence; nothing is downloaded or bought without approval |
| D-17 | How the AI service learns a seeker's own name and email for masking | **Decided 11 Dec 2026** (Prof. Mamdouh): keyed fingerprints only. Core sends a fresh random key per release and HMAC-SHA256 fingerprints of the normalized name and email with their word counts; the AI service masks the matching word windows and never receives the values, keeping doc 04 §8 (identifiers never joined into AI payloads) as written. The phone number stays in the identity provider and is not fingerprinted. Record: `docs/evidence/MS-3/cv-processing-t-06-02.md` |
| D-18 | Temporary verification exception: PR 48 merged into `develop` without CI | **Authorized 11 Dec 2026** (Prof. Mamdouh), subject to a satisfactory review of consent, fingerprints, audit, replacement and outcome handling, because GitHub Actions still refuses all jobs for account billing. Separate from D-13 and D-14. CI, CodeQL, secret scanning and SBOM/licence checks must rerun on `develop` once billing is restored; no `main` change or public sync until then. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-11-c.md` |
| D-19 | Fetching pinned model files and ClamAV signatures into the build environment | **Decided 12 Dec 2026, 08:44 UTC** (Prof. Mamdouh): the environment may reach Hugging Face, its file CDN and the ClamAV signature mirror to fetch pinned, hash-checked files that run locally on synthetic data at no cost. No provider or gateway call to an external model, no spending. Used for the NER models (PR 52), BGE-M3 (PR 53) and official ClamAV signatures (PR 49). This is not the OD-05 model decision |
| D-20 | Eligibility checks in match runs (location, experience, qualification) | **Decided 12 Dec 2026, 10:10 UTC** (Prof. Mamdouh): flag only until the Client decides. Every check is evaluated, logged per run and per seeker and shown to the reviewer; nobody is left out of scoring. Exclusion stays a configuration setting (`core.scoring_configs.filters`). Record: `docs/evidence/MS-3/matcher-t-05-08.md` |
| D-21 | Temporary verification exception: PRs 49 to 57 merged into `develop` without CI | **Authorized 12 Dec 2026, 13:12 UTC** (Prof. Mamdouh, decision card), because GitHub Actions still refuses all jobs for account billing. Separate from D-13, D-14 and D-18. PRs 49 to 56 were fast-forwarded into `develop` in order at 13:14 UTC (`develop` e30142f); PR 57 follows with D-22 and D-23 included. CI, CodeQL, secret scanning and SBOM/licence checks must rerun on `develop` once billing is restored; no `main` change or public sync until then. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-12.md` |
| D-22 | Dependency licences outside the MIT/Apache-2.0/BSD/ISC/OFL/PostgreSQL policy | **Approved 12 Dec 2026, 13:12 UTC** (Prof. Mamdouh, decision card): certifi (MPL-2.0), typing-extensions (PSF-2.0), numpy (composite permissive), pypdfium2 (BSD-3-Clause/Apache-2.0 with bundled permissive libraries), tslib (0BSD), postgres (Unlicense), caniuse-lite (CC-BY-4.0, build-time data), @img/sharp-libvips-linux-x64 and -linuxmusl-x64 (LGPL-3.0-or-later, dynamically linked, unmodified); and isexe (BlueOak-1.0.0, reached only through drizzle's unused optional gel peer), approved separately at 13:22 UTC. Each is listed with status `approved` in `docs/governance/licence-exceptions.json`; any other licence still fails the checks. |
| D-23 | Name-part fingerprints for masking | **Decided 12 Dec 2026, 13:12 UTC** (Prof. Mamdouh, decision card): besides the full name (D-17), core sends a keyed fingerprint for each distinct name word with at least three letters that is not a particle (bin, ibn, abu, abd, بن، بنت، ابن، أبو، آل، عبد …), so an OCR misreading of one name word no longer leaves the others unmasked. Values still never leave core. Shared rule and test vector in `cv-processing.ts` (`nameParts`) and `masking/fingerprints.py` (`name_parts`). Evidence: `docs/evidence/MS-3/ocr-arabic-english.md`, harness rerun in `docs/evidence/MS-3/evaluation/`. |
| D-24 | CI triggers: one full run per commit to validate | **Approved 12 Dec 2026, 14:32 UTC** (Prof. Mamdouh), to cut duplicate Actions minutes without weakening assurance. CI and CodeQL run in full on every pull request (any base branch) and on every push to `main` and `develop`; feature-branch pushes without a pull request run only on demand (`workflow_dispatch`). No required job is skipped by a condition. Record: `docs/governance/REPOSITORY_POLICY.md` §6. No spending change. |
| D-25 | Who sees the ranked list before MS-4 (criterion A-13) | **Decided 12 Dec 2026, 15:28 UTC** (Prof. Mamdouh, decision card): platform administrators (TOTP) get an audited, read-only ranked list per vacancy in the web app (`/admin`, permission `match.results.read`); candidates appear only under the run's pseudonymous reference, with components, grounded reasons, eligibility flags, versions and the recommendation notice; seekers who left the matching pool are not shown. The employer sees only the matching status (not run, running, awaiting review, failed), never a count or candidate. Reviewer access comes with review assignments (T-06-04, MS-4) and the reviewer-model decisions (OD-01, OD-22). Evidence: `docs/evidence/MS-3/ranked-list-admin.md`. |
| D-26 | Temporary verification exception: PRs 59 to 62, promotion to `main` and public sync 4 without CI | **Authorized 12 Dec 2026, 15:50 UTC** (Prof. Mamdouh, project chat), because GitHub Actions still refuses all jobs for account billing. PRs 60, 59, 61 and 62 merged into `develop` in that order (`4fe5710`), local validation recorded, PR 58 promoted to `main`, public copy synchronized after the confidentiality review. For this release only, it replaces the condition in D-13, D-14, D-18 and D-21 that nothing reaches `main` or the public copy before CI; those exceptions and D-26 stay open until CI and CodeQL pass. Record: `docs/evidence/MS-3/ci-verification-exception-2026-12-12-b.md`; validation: `docs/evidence/closure/final-validation-2026-12-12.md` |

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
| D-11 branch protection (GitHub Pro) | Pending governance action | CI runs on every pull request and every push to `main` and `develop` (D-24) |
