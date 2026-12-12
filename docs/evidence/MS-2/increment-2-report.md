# Increment 2 report: employer vacancy file and seeker onboarding

Date: 11 Dec 2026. Plan and conditions: [execution-plan.md](execution-plan.md). Traceability and test detail: [README.md](README.md). Status of the 13 criteria: doc 14 §10. Synthetic data only. Authorization to build is not Client scope approval or Gate 1 sign-off; MS-1 stays open.

## 1. Capabilities delivered

| Capability | Tasks |
|---|---|
| Reference data: versioned import with validation, one published version, rollback, Arabic-normalised search, localization guidance with source and date (never a filter or score input) | T-04-03, T-04-04 |
| Establishment registration and activation lifecycle (draft → pending → active / rejected → suspended → reinstated), guarded in the database; activation by administrator API until the MS-6 screens | T-04-05 |
| Vacancy file: structured fields, classification card from the reference data, skills with importance and provenance, employer confirmation, lifecycle draft → published → paused → closed; any title or description change withdraws the confirmation | T-04-10, T-04-11 |
| Consent per purpose with versioned bilingual texts (provisional), grant, decline, withdrawal dated with a 24 h effective time, append-only per-person records, guard used by other modules | T-04-06 |
| Seeker profile with name and email encrypted at rest, experiences, qualifications, skills with provenance and confirmation, readiness | T-04-07, T-04-09 |
| CV upload to quarantine through a signed one-time URL, consent guard, size, type and first-byte checks, replacement and deletion; waits for the scan (increment 3) | T-04-08 |
| Web screens for both journeys in Arabic and English (SK-01…05, SK-12, EM-01…07) | T-07-01 (In Review); T-07-02, -03, -04, -07, -08, -09, -10 (In Progress, parts remain) |

## 2. Journeys working end to end

Recorded by `apps/web/e2e-journeys/increment2.spec.ts` against Keycloak 26.0.8, the core API running as the application role (row-level security applies) and the web app. Screenshots under `test-results/journey/increment2/`; CI keeps a video per journey (artifact `increment-journeys`) once Actions runs again.

- **J-SK-1 and J-SK-4 (seeker, ar then en):** invitation and SMS sign-in; consents first, each with what it allows and what happens without it; manual profile; CV into quarantine («بانتظار الفحص»); experience; skills from the reference data, confirmed; profile ready for matching; withdrawal of matching with the 24 h effect and the open decision stated; profile no longer eligible; English pages left to right.
- **J-EM-1 and J-EM-2 (delegate, ar then en):** invitation and email sign-in; registration; submission (pending); draft vacancy prepared while pending; details, occupation, required skill, confirmation; publish refused with the reason while the establishment is not active; administrator activates; publish; ready for matching; editing withdraws the confirmation; re-confirm; pause; close with a reason; history with roles; English file; a vacancy outside the establishment answers 404.

## 3. Acceptance criteria

| Criterion | State |
|---|---|
| A-1 permission matrix | Met for every current operation (new permissions included) |
| A-2 cross-tenant isolation | Met for every current tenant table; person-scoped tables isolated by person |
| A-5 consent before processing | **Partially met.** CV upload refuses without the `cv_processing` consent (403 `CONSENT_REQUIRED`, also after withdrawal), and since the review the database refuses to start parsing a CV without a standing consent. The AI component (scan, extraction, matching pool) follows in increment 3 |
| A-6 only activated establishments publish | **Met, subject to the final review evidence** (consolidated review and green CI): pending, rejected and suspended refused through the API, pending also through direct SQL |
| A-9 no protected attributes as features | **Partially met:** no field or column for them and the API refuses them; the feature-allowlist test belongs to matching (increment 3) |
| A-13 recorded ar/en demo | **Evidence recorded locally, pending verification and repository integration:** screenshots and journeys from the local run; the CI recording follows once Actions runs and the PRs are merged |
| A-7, A-8, A-10, A-11, A-12 | Increment 3 |

Increment 2 and its criteria are **not complete**: they stay open until the evidence is committed to `develop` and the required CI checks pass on the latest PR heads. Local results are interim evidence only.

## 4. Test and security evidence

- Core API unit tests: 402 passed. Integration tests (PostgreSQL, app role): 116 passed, 1 skipped.
- Web unit tests: 17. Browser journeys: 7 passed (increments 1 and 2), 2 idle-timeout journeys skipped by design in that run.
- Security checks in the tests: permission matrix per operation and role; 404 for other tenants and other persons; database triggers refuse skipped lifecycle steps; append-only consent records; encrypted identifiers verified in the database; signed upload URLs refuse a wrong type, size or signature; the file name is never stored; audit and outbox entries asserted for consent, CV and vacancy changes.
- Typecheck, lint, RTL lint, synthetic-data scan, link check, dependency rules and secret scan pass locally.
- **CI has not run** since about 08:49 UTC: GitHub Actions refuses jobs because of the account's billing. Every result above is local. No pull request is merged.

## 5. Open risks and decisions

- **GitHub Actions billing (blocker):** PRs 33–39 wait for green CI before they are merged into develop in order.
- **Provisional configuration** (the sources define no values): establishment size bands, contract types, qualification and language levels, minimum description length (80), level bands (entry 0, mid 3, senior 7 years), HR scope `assigned`. All are environment settings for the Client to confirm.
- **Consent texts are provisional** until the DPIA and the legal opinion; `share_with_employer` may merge into `matching`.
- **OD-27** (effect of withdrawal on open nominations) and **OD-28**: not implemented; the withdrawal screen says the effect is undecided.
- **Field encryption key:** a local key provider; production refuses it until the provider KMS (T-11-03, blocked on hosting).
- **Object storage:** a development driver; the S3-compatible adapter comes with portable staging in increment 3.
- **Screens built ahead of MS-4:** see §7. They stay MS-4 tasks.
- **F-03:** importance is now editable on the classification card; re-test in R2.
- Reviewer access to vacancies arrives in MS-4. CF-12, CF-13, CF-14 and OD-25…OD-28 remain visible and open.

## 6. Commits and milestone status

| PR | Branch | Content |
|---|---|---|
| 33 | `feature/T-04-03-reference-data` | Reference data |
| 34 | `feature/T-04-05-establishments` | Establishments |
| 35 | `feature/T-04-10-vacancy-file` | Vacancy file |
| 36 | `feature/T-04-06-consents` | Consents |
| 37 | `feature/T-04-07-seeker-profile` | Seeker profile and skills |
| 38 | `feature/T-04-08-cv-quarantine` | CV quarantine |
| 39 | `feature/T-07-increment2-screens` | Screens and journeys |

The PRs are stacked in this order. Tasks T-04-03 to T-04-11 are In Review; T-11-03 is blocked. MS-2 and MS-3 stay open; increment 3 (AI pipeline v0 and portable staging) is next. `main` is unchanged.

## 7. Early delivery of MS-4 screens

The two journeys (J-SK-1/J-SK-4 for the seeker, J-EM-1/J-EM-2 for the employer) cannot run end to end through the API alone, so the screens they pass through were built in increment 2 as an implementation dependency. Milestone ownership does not change: these remain MS-4 tasks (doc 21), and a screen existing does not complete its task. Each task closes only against its own acceptance criterion in doc 13.

| Task (MS-4) | Built in increment 2 | Still needed for its acceptance criterion | Status |
|---|---|---|---|
| T-07-01 Seeker first run | Invitation landing, consents, home | Human review of J-SK-1 steps 1–5 | In Review |
| T-07-02 Seeker profile | Manual entry with validation | Autosave | In Progress |
| T-07-03 CV upload with staged processing | Upload to quarantine with error states | Staged processing display (scan, extraction) after increment 3 | In Progress |
| T-07-04 Skills review and confirmation | Manual skills, confirmation | Evidence spans from extraction (bidi-isolated), confirmation feeding eligibility | In Progress |
| T-07-07 Privacy centre and data requests | Purposes, withdrawal with 24 h text, history | Data-subject requests (T-04-12) | In Progress |
| T-07-08 Establishment registration and profile | Registration and pending activation | Establishment profile EM-13 | In Progress |
| T-07-09 Vacancies list and editor | List and editor with validation | Autosave and the extraction trigger (T-05-06) | In Progress |
| T-07-10 Classification card and skills confirmation | Card with note, source and date; confirmation; importance editable (F-03) | R2 re-test of F-03 | In Progress |

## 8. Technical review (11 Dec 2026)

The consolidated review of PRs 33–39 is in `docs/evidence/MS-2/increment-2-review.md`. Its fixes are in a follow-up PR stacked on PR 39, so the reviewed branches and commits stay as they are.
