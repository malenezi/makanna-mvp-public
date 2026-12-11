# 02 · Requirements Traceability

Status: Draft v0.1, 10 Dec 2026. Labels and conflict IDs (CF-xx), open decisions (OD-xx) are defined in `01_PRODUCT_CONTEXT.md`.

## 0. How to read this matrix

Every requirement has a **destination** in each layer:

| Column | Points to |
|---|---|
| Module | `05_MODULE_CATALOG.md` — core modules `M01–M14`, AI service modules `A01–A08`, frontend `F01–F02`, platform `P01` |
| Journey | `08_USER_JOURNEYS.md` — `J-SK-n` seeker, `J-EM-n` employer, `J-RV-n` reviewer, `J-AD-n` admin |
| Screen | `11_SCREEN_CATALOG.md` — `SH` shared, `SK` seeker, `EM` employer, `RV` reviewer, `AD` admin |
| API / service | `04_SYSTEM_ARCHITECTURE.md` §6 API families |
| Entity | `04_SYSTEM_ARCHITECTURE.md` §7 domain model |
| Tasks | `13_IMPLEMENTATION_TASK_REGISTER.md` — each task lists the requirement IDs it satisfies (reverse index in §6 below) |

Requirement ID sources: RFP capability acceptance criteria are split into atomic IDs `C1.1…`; business rules `BR-01…08`; AI requirements `AI-xx`; NFRs `N1…N14`; security `SEC-xx`; UX `UX-xx`; TR-only requirements `TR-xx`.

**Module key:** M01 identity-access · M02 establishments · M03 candidates · M04 vacancies · M05 reference-data · M06 matching · M07 review · M08 pipeline · M09 privacy · M10 notifications · M11 reporting · M12 audit · M13 skills-gap · M14 integration-ports · A01 ingestion · A02 pii-masking · A03 extraction · A04 embeddings · A05 matcher · A06 explanations · A07 model-gateway · A08 evaluation · F01 web · F02 ui · P01 platform.

---

## 1. Capabilities C1–C10 (RFP §3.2, Annex A)

### C1 — Login, roles and tenant isolation (Annex A 1.1–1.4) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance (test) |
|---|---|---|---|---|---|---|---|
| C1.1 | 6-digit OTP by SMS, email fallback | M01, M14 | J-SK-1, J-EM-1 | SH-02, SH-03 | `/v1/auth/otp/*` via Keycloak custom authenticator; SMS & email adapters | User, OtpChallenge (Keycloak) | E2E: OTP delivered via stub adapter; email fallback path |
| C1.2 | OTP expires ≤ 5 min; 5 attempts then 15-min lockout; resend ≤ 1/60 s | M01 | J-SK-1 | SH-03 | Keycloak config + rate limiter | — | Unit + E2E time-travel tests for expiry, lockout, throttle |
| C1.3 | Idle timeout 30 min (15 min admin) | M01, F01 | all | SH-07 (session expired) | Keycloak session policy per client | Session | E2E idle timer per role |
| C1.4 | Four roles + permission matrix covered by automated tests for 100 % of endpoints | M01 | — | — | `@Permission()` guard; generated matrix test | RoleAssignment | CI job fails if any OpenAPI operation lacks a matrix test row |
| C1.5 | Tenant isolation in DB (RLS) and API; negative cross-tenant tests | M01, all tenant modules | — | — | RLS policies; tenant context interceptor | all tenant tables carry `establishment_id` | Negative tests: tenant A token cannot read/write tenant B rows via API or direct SQL with app role |
| C1.6 | TOTP second factor for administrators | M01 | J-AD-1 | SH-04 | Keycloak OTP policy (admin realm/client) | — | E2E: admin cannot reach `/admin` without TOTP |
| C1.7 | Establishment activation by admin (1.4) | M02 | J-EM-1, J-AD-1 | EM-02, AD-02 | `/v1/establishments/{id}/activate` | Establishment | Vacancy publish blocked before activation (see BR-06) |
| C1.8 | Invitation-based onboarding; no open registration | M01, M02 | J-SK-1, J-EM-1 | SH-05 | `/v1/invitations` | Invitation | Sign-up without valid invitation token rejected |

### C2 — Candidate profile and CV processing (2.1–2.3) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C2.1 | Manual profile entry | M03 | J-SK-1 | SK-03 | `/v1/me/profile` | CandidateProfile, Experience, Qualification, LanguageSkill | Seeker can complete profile without CV |
| C2.2 | Upload PDF/DOCX ≤ 5 MB incl. scanned PDF (OCR) | M03, A01 | J-SK-1 | SK-04 | `/v1/me/cv` (presigned upload) → AI `/jobs/parse` | CvDocument | Oversize/wrong type rejected client- and server-side; scanned PDF produces text |
| C2.3 | Malware scan before processing | M14, A01 | J-SK-1 | SK-04 | Malware-scan adapter (ClamAV) | CvDocument.scan_status | EICAR test file quarantined, never parsed |
| C2.4 | Arabic and English extraction; skills shown within 60 s for 95 % of uploads | A01–A03, M03 | J-SK-1 | SK-04, SK-05 | AI `/jobs/extract-cv`; completion callback | CandidateSkill (taxonomy_id, span, confidence) | Load test on staging corpus: p95 ≤ 60 s |
| C2.5 | Candidate adds, edits, removes skills | M03 | J-SK-3 | SK-05 | `/v1/me/skills` | CandidateSkill (source = extracted/self) | CRUD + audit event |
| C2.6 | Skill edits re-run matching within 15 min | M03, M06 | J-SK-3 | SK-05 | `candidate.skills_changed` outbox event → rematch scheduler | MatchRun | Integration test: edit → new MatchRun ≤ 15 min; BR-04 overrides preserved |
| C2.7 | No processing of any kind before consent recorded | M09, M03, A07 | J-SK-1 | SK-01 | Consent guard on CV endpoints + AI job precondition | ConsentRecord | Upload/parse refused without `cv_processing` consent (see BR-05) |

### C3 — Employers and vacancies (3.1–3.4) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C3.1 | Establishment registration and profile | M02 | J-EM-1 | EM-01, EM-13 | `/v1/establishments` | Establishment, EconomicActivity | Registered establishment is `pending_activation` |
| C3.2 | No vacancy published before activation | M04, M02 | J-EM-2 | EM-05 | Publish command checks `establishment.status = active` | Vacancy | Negative test |
| C3.3 | Lifecycle draft → published → paused → closed | M04 | J-EM-2 | EM-04, EM-07 | `/v1/vacancies/{id}:publish|pause|close` | Vacancy.status | State-transition table tests |
| C3.4 | Structured fields: title, job family, location, contract type, experience, qualifications, languages, required/preferred skills | M04, M05 | J-EM-2 | EM-05 | `/v1/vacancies` | Vacancy, VacancySkill | Schema validation (shared zod/OpenAPI) |
| C3.5 | Skills extracted from description; employer must confirm before matching | M04, A03 | J-EM-2 | EM-06 | AI `/jobs/extract-vacancy`; `/v1/vacancies/{id}/skills:confirm` | VacancySkill.confirmed_at | Match run refused while unconfirmed |
| C3.6 | Vacancy classification card (occupation, skills, level, establishment context) | M04, M05, A03 | J-EM-2 | EM-06, EM-07 | `/v1/vacancies/{id}/classification` | VacancyClassification, Occupation, OccupationFamily | Occupation suggested by system, confirmed by employer; never derived from establishment activity (TR §27) |
| C3.7 | Localization tag (derived from occupation × localization-decision table; guidance, not legal advice; source + update date shown) | M04, M05 | J-EM-2 | EM-06, EM-07 | derived on confirm | LocalizationDecision | Tag shows source and date; applied as visible filter only (BR-07) |

### C4 — Explainable matching and reviewer approval (4.1–4.6) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C4.1 | Embeddings and hybrid matching (filters + semantic recall) | A04, A05, M06 | J-RV-1 | — | AI `/jobs/match` | MatchRun, CandidateEmbedding | Integration test with synthetic pool |
| C4.2 | Ranked list by composite score; ≥ 3 readable evidence-based reasons per candidate; model + scoring-config version displayed | A05, A06, M06 | J-RV-1, J-EM-3 | RV-02, RV-03, EM-07, EM-08 | `/v1/vacancies/{id}/match-runs/{run}/results` | MatchResult, MatchReason, ScoringConfig | Every result row has ≥ 3 reasons whose cited skills exist in profile (AI-05) |
| C4.3 | Reviewer approves, removes, reorders, adds with mandatory reason | M07 | J-RV-1, J-RV-2 | RV-02, RV-04 | `/v1/reviews/{vacancyId}/decisions` | ReviewDecision | Reason required (400 without); audit event |
| C4.4 | Nothing reaches employer before approval; no automated rejection path | M07, M08 | J-RV-1 | RV-05 | Shortlist publish command | Application(status=approved_shared) | Negative tests on employer endpoints; code search: no transition to Closed by system actor except consent withdrawal (see BR-02) |
| C4.5 | Reviewer override log (+) preserved against re-matching | M07, M06 | J-RV-3 | RV-06 | Override store consulted by rematch | ReviewDecision(kind=override) | Rematch test: removed candidate stays removed; added stays added; manual order respected |
| C4.6 | Offer-readiness indicator per vacancy (+): ready / near / gap | M06 | J-EM-3 | EM-07, AD-01 | derived from approved list + gap | ReadinessSignal | Rule table unit tests (TR §28 tier 0) |
| C4.7 | PII masking; model gateway with cost caps (4.6) | A02, A07 | — | AD-07 | gateway middleware | ModelCall log (no PII) | 100 % masking on independent test set; cap alert at 80 %, hard stop at 100 % |
| C4.8 | Mandatory disclaimer on every recommendation | F01 | J-RV-1, J-EM-3, J-SK-2 | RV-02, EM-07, SK-07 | — | — | UI test: disclaimer present wherever reasons appear (TR §160.5) |

### C5 — Recruitment pipeline (5.1–5.4) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C5.1 | Eight-status state machine, predefined transitions only, each dated and attributed | M08 | J-EM-3, J-SK-2 | EM-07, SK-06, SK-07 | `/v1/applications/{id}/transitions` | Application, PipelineEvent | Exhaustive transition-table tests; illegal transitions 409 |
| C5.2 | Closed reachable from any open status with mandatory reason code | M08 | J-EM-3, J-SK-2 | EM-07, SK-09 | same | PipelineEvent.reason_code | Reason codes: not_approved, withdrawn, not_selected, offer_declined, no_show (+ OD-03) |
| C5.3 | Interview scheduling: employer proposes slots, candidate confirms | M08 | J-EM-3, J-SK-2 | EM-09, SK-08 | `/v1/interviews` | Interview, InterviewSlot | Slot confirmation moves status to Interview scheduled |
| C5.4 | Offer record; candidate accepts or rejects | M08 | J-EM-3, J-SK-2 | EM-10, SK-09 | `/v1/offers` | Offer | Accept → Offer accepted; reject → Closed(offer_declined) |
| C5.5 | Joining confirmation (+) | M08 | J-EM-3, J-SK-2 | EM-11, SK-10 | `/v1/joinings` | Joining | Joined (confirmed) recorded with date; "confirmed by establishment" label (OD-14) |

### C6 — Dashboards (6.1–6.2) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C6.1 | Employer dashboard (own establishment) | M11 | J-EM-4 | EM-03 | `/v1/reports/indicators?scope=establishment` | IndicatorSnapshot (MV) | RLS applies to report views |
| C6.2 | Admin dashboard with six indicators, filters: establishment, job family, period, localization tag | M11 | J-AD-5 | AD-01 | `/v1/reports/indicators` | MV over PipelineEvent | Reconciliation test: each indicator = direct SQL on events (100 %) |
| C6.3 | Refresh ≤ 15 min | M11 | — | AD-01 | scheduled MV refresh | — | Freshness timestamp shown; alert if stale > 15 min |
| C6.4 | CSV export | M11 | J-EM-4, J-AD-5 | EM-03, AD-01 | `/v1/reports/indicators.csv` | — | CSV columns match on-screen values; UTF-8 BOM for Arabic Excel |
| C6.5 | Indicators computed from recorded events, never constants (TR §158.5) | M11 | — | — | — | — | Fixture test with seeded events |

### C7 — Consent, data rights, audit (7.1–7.3) · P0

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C7.1 | Per-purpose consent and withdrawal | M09 | J-SK-1, J-SK-4 | SK-01, SK-12, AD-08 | `/v1/me/consents` | ConsentPurpose, ConsentRecord (text version, timestamp) | Consent text version stored with each grant |
| C7.2 | Withdrawal stops all use within 24 h | M09, M06, A04 | J-SK-4 | SK-12 | `consent.withdrawn` event → purge from pool/index | CandidateEmbedding | Test: withdrawn candidate absent from match steps 7–11 within SLA; open applications handled per OD |
| C7.3 | Data-subject requests (access, correction, deletion, copy) tracked to closure | M09 | J-SK-4, J-AD-3 | SK-12, SK-13, AD-09 | `/v1/me/data-requests`, `/v1/admin/data-requests` | DataSubjectRequest | Status lifecycle; deletion covers rows, embeddings, objects, caches, indexes |
| C7.4 | Append-only, tamper-evident (hash-chained) audit log; nobody can alter/delete | M12 | J-AD-4 | AD-10 | internal `AuditWriter`; `/v1/admin/audit` (read) | AuditEvent | DB grants deny UPDATE/DELETE; chain verification job detects tamper |

### C8–C10 · P1

| Req ID | Requirement | Module | Journey | Screen | API / service | Entity | Acceptance |
|---|---|---|---|---|---|---|---|
| C8.1 | Per candidate–vacancy pair: missing must-have skills | M13, A05 | J-SK-5 | SK-11, RV-03 | `/v1/me/applications/{id}/skill-gap` | SkillGap (derived) | Gap = required skills not in confirmed profile |
| C8.2 | ≥ 1 development pathway from Client-approved catalogue; no LMS | M13, M05 | J-SK-5, J-AD-6 | SK-11, AD-12 | `/v1/admin/pathways` | PathwayCatalogItem | Pathway shown only from approved catalogue |
| C9.1 | SMS + email for pipeline events, p95 ≤ 5 min, only to consenting users | M10, M14 | J-SK-2 | SH-06 | outbox → notification worker | Notification | Delivery latency metric; consent check unit test |
| C9.2 | Bilingual templates editable by admins | M10 | J-AD-7 | AD-11 | `/v1/admin/notification-templates` | NotificationTemplate (ar/en, version) | Preview + versioning |
| C10.1 | English for all seeker and employer screens | F01 | all | all SK, EM | next-intl `en` catalogue | — | Type-checked translation completeness |
| C10.2 | i18n framework is P0 | F01, F02 | — | all | next-intl, ICU | — | Build fails on missing keys (AUI §6) |

---

## 2. Business rules (RFP §3.3; TR §153.2 mapping)

| Rule | Statement (short) | TR equivalent | Enforced in | Proof |
|---|---|---|---|---|
| BR-01 | No candidate data to employer without reviewer approval for that vacancy | قع4 | M07 publish command; M08 employer queries filter `status ≥ approved_shared`; RLS policy on application view | Negative API tests; Sev-1 if violated |
| BR-02 | Never reject automatically; low scores only affect order/visibility | قع6 | M06/M08: no system actor transition to Closed except data-rights flows; queue shows all results | Static check + test that system actor cannot call `close` |
| BR-03 | Rank = composite score; LLM extracts and phrases only | قع11 | A05 deterministic scorer; A06 explanation never alters order | Reproducibility test: same inputs + config ⇒ same order |
| BR-04 | Reviewer overrides preserved across re-match and model updates | TR §30.2 | M07 override store applied after scoring in M06 | Rematch regression tests |
| BR-05 | No CV parsed, embedded or matched before consent for that purpose | قع1 | M09 guard + A07 precondition | Negative tests |
| BR-06 | Only activated establishments publish; only confirmed vacancy skills used | قع2, قع3 | M04 commands; A05 reads confirmed skills only | Negative tests |
| BR-07 | Eligibility rules (e.g. localization designation) are visible logged filters, never hidden features | TR §78 | A05 filter stage logs each filter; reviewer UI shows applied filters | Filter log present in MatchRun |
| BR-08 | Every state change, approval, override, consent event, admin action audited with user, role, timestamp, model version | قع5, قع9 | M12 AuditWriter called in same transaction (outbox) | Coverage test: list of auditable commands × audit assertion |
| TR-01 | Thresholds changed only by CR, never after results | قع12 | Process (A08 registry locks thresholds per gate) | Registry record |
| TR-02 | No text leaves to an external model before masking | قع10 | A07 | Masking test set |
| TR-03 | No `sector` column on vacancy; sector derived from establishment activity for reporting only | TR §77 | M04 schema | Schema review |
| TR-04 | Taxonomy is reference data, not code; adding a job family is a data update | TR §72 | M05 | Import test with new family, no deploy |

## 3. AI requirements (RFP §5)

| Req ID | Requirement | Module | Evidence |
|---|---|---|---|
| AI-01 | Parse Arabic/English PDF and DOCX incl. scanned and mixed content | A01 | Parsing test corpus |
| AI-02 | Skill extraction to approved taxonomy with source evidence and confidence | A03, M05 | Extraction F1 ≥ 0.75 per language |
| AI-03 | Vacancy skill extraction and classification (job family, required vs preferred, classification card) | A03 | Vacancy test set |
| AI-04 | Hybrid matching: eligibility rules + semantic similarity, transparent composite score (required coverage, preferred coverage, semantic similarity, experience relevance, qualifications & languages fit) | A05 | P@5 ≥ 70 %, NDCG@10 ≥ 0.75 |
| AI-05 | Explanations grounded in stored evidence; no reason may cite a skill absent from profile | A06 | Grounding validator in CI |
| AI-06 | Weights configurable by admins, versioned, stored with every result | M06, A05 | ScoringConfig version on each MatchResult |
| AI-07 | Protected attributes (gender, age, nationality, marital status…) never features | A05 | Feature allow-list test |
| AI-08 | Reasons in viewer's language | A06, F01 | Reason codes + bilingual templates |
| AI-09 | Overrides fed back into evaluation | M07, A08 | Override export to harness |
| AI-10 | Evaluation harness on demand and in CI, by language and job family | A08 | CI job + report |
| AI-11 | Model registry (model, prompt, scoring versions); change ⇒ harness re-run before release | A08, A07 | Release gate |
| AI-12 | Prompt-injection defences, output schema validation, OWASP LLM Top 10 | A03, A06, A07 | Security tests |
| AI-13 | Monitoring of override rate, extraction confidence, score drift with admin alerts | A08, M11 | AD-07 |
| AI-14 | Cost caps per request and per month; alert 80 %, hard stop + graceful fallback 100 % | A07 | Gateway tests |
| AI-15 | No Client data used to train third-party models | A07, contracts | Provider config review |
| AI-16 | Matching latency p95 < 5 s on 10,000 profiles | A05, A04 | Load test |
| AI-17 | Exposure gap ≤ 20 % between agreed groups | A08 | Fairness report (OD-07) |
| AI-18 | Reference dataset: dev/test split; test frozen by Client; κ ≥ 0.6; 0–3 grades | A08 | Dataset manifest |

## 4. Non-functional, security and UX

| Req ID | Requirement | Module | Evidence |
|---|---|---|---|
| N1 | API p95 < 500 ms @ 200 users; LCP < 2.5 s on 4G | all, F01 | k6 load test; Lighthouse CI |
| N2 | ×10 by configuration | P01 | Capacity model |
| N3 | 99.5 % monthly | P01 | Uptime dashboard |
| N4 | Daily backup + PITR; RPO 1 h; RTO 8 h | P01 | Restore drill record |
| N5 | 3 envs; automated reversible deploys; runbooks | P01 | Live deploy/rollback |
| N6 | Structured logs (no PII), metrics, traces, alerts | P01, all | OTel dashboards; log PII scanner |
| N7 | In-Kingdom residency for everything | P01, A07 | Data-flow map |
| N8 | ASVS L2; SAST/deps/container scans | P01 | CI reports |
| N9 | TLS 1.2+; AES-256; column encryption; KMS | P01, M03, M01 | Config review |
| N10 | ≥ 70 % coverage core logic; no Sev 1–2 | all | CI coverage gate |
| N11 | RTL correct; WCAG 2.1 AA; browsers | F01, F02 | axe + manual audit |
| N12 | ar/en; Gregorian + Hijri option; Asia/Riyadh | F01, F02 | UAT |
| N13 | Standards, OpenAPI, ADRs, README per module | all | Code review |
| N14 | Permissive licences; SBOM | P01 | License scan |
| SEC-01 | PDPL compliance; DPIA; RoPA; breach procedure | M09, process | Documents |
| SEC-02 | Least privilege, no shared/default accounts, quarterly access review support | M01, AD-03 | Access report export |
| SEC-03 | Threat model at Gate 1; peer review; secret scanning; signed artefacts | P01 | Repo settings, CI |
| SEC-04 | Independent pen test + retest; no open critical/high | process | Report |
| SEC-05 | PII never in logs/analytics; real data only after DPIA | P01, M09 | Log scanner; env guard |
| SEC-06 | Admin roles granted, never self-selected; every role change audited (TR §158.8) | M01, M12 | Test |
| UX-01 | Arabic-first, RTL-designed components, tables, charts | F02 | Design review |
| UX-02 | Every screen: loading, empty, error, success, permission-denied states | F01, F02 | Screen DoD checklist |
| UX-03 | Reasons understandable without training, with model version | F01 | Usability test |
| UX-04 | Documented design system + coded components (Figma source + code) handed over | F02 | Storybook + Figma |
| UX-05 | Usability test of clickable prototype, ≥ 5 users per primary journey before Gate 1 (**met by simulated validation per instruction of 10 Dec 2026; deviation CF-12 to be accepted at Gate 1**) | process | Validation report (doc 22) |
| UX-06 | Analytics event plan without personal data | F01 | Event plan doc |
| X1 | REST + OpenAPI; adapter ports for future external systems | M14 | OpenAPI; port interfaces |
| X2 | Three environments, CI/CD, infrastructure as code | P01 | Rebuild from repo; pipeline runs |
| X3 | Monitoring, backup, restore drill | P01 | Dashboards; restore drill record |
| X4 | Automated tests and QA | all | CI reports; DoD (doc 12 §5) |
| X5 | Load and performance testing | P01 | k6 report |
| X6 | Independent penetration test and retest | process | Pen-test and retest reports |
| X7 | AI evaluation on frozen dataset | A08 | Harness report at gates |
| X8 | UAT support | process | UAT log and sign-off |
| X9 | Production deployment in-Kingdom | P01 | Go-live checklist |
| X10 | Documentation, runbooks, training, handover | process | Handover pack |
| X11 | Project management and reporting | process | Weekly reports |
| X12 | 90-day defect warranty | process | Warranty log |

## 5. Coverage check

| Layer | Requirements without destination |
|---|---|
| Modules | None. Every C, BR, AI, N, SEC, UX row has a module. |
| Journeys | NFR/SEC rows are cross-cutting by design. All C1–C10 rows have a journey. |
| Screens | C1.4, C1.5, C4.1, C4.7(part), C6.5, BR-03 are backend-only by design. |
| Entities | All functional rows map to entities in `04_SYSTEM_ARCHITECTURE.md` §7. |

Out-of-scope items (RFP §3.6) intentionally have no destination except M14 port interfaces (design only).

## 6. Reverse index (requirement → tasks)

Maintained in `13_IMPLEMENTATION_TASK_REGISTER.md` column "Requirements". To find tasks for a requirement, search that file for its ID (e.g. `C4.5`).

## 6. Requirement → task → milestone (generated 10 Dec 2026 from doc 13)

Module, journey and screen for each requirement are in the tables above; tasks and milestones below come from doc 13 §2 and §5. Regenerate after any register change.

| Requirement | Tasks | Milestones |
|---|---|---|
| C1.1 | T-03-02, T-10-02 | MS-2, MS-7 |
| C1.2 | T-03-02 | MS-2 |
| C1.3 | T-03-01, T-03-05, T-09-01 | MS-2, MS-6 |
| C1.4 | T-03-01, T-03-06, T-03-08 | MS-2 |
| C1.5 | T-03-07, T-03-09 | MS-2 |
| C1.6 | T-03-03, T-09-01 | MS-2, MS-6 |
| C1.7 | T-04-05, T-07-08, T-09-02 | MS-2, MS-4, MS-6 |
| C1.8 | T-03-10, T-07-01, T-07-13 | MS-2, MS-4 |
| C2.1 | T-04-07, T-07-02 | MS-2, MS-4 |
| C2.2 | T-04-08, T-05-04, T-07-03 | MS-2, MS-3, MS-4 |
| C2.3 | T-05-04, T-07-03 | MS-3, MS-4 |
| C2.4 | T-05-05, T-06-02, T-07-03, T-11-05 | MS-3, MS-4, MS-9 |
| C2.5 | T-04-09, T-07-04 | MS-2, MS-4 |
| C2.6 | T-06-03 | MS-4 |
| C2.7 | T-06-02 | MS-4 |
| C3.1 | T-04-05, T-07-08 | MS-2, MS-4 |
| C3.2 | T-04-10 | MS-2 |
| C3.3 | T-04-10, T-07-09 | MS-2, MS-4 |
| C3.4 | T-04-10, T-07-09 | MS-2, MS-4 |
| C3.5 | T-04-11, T-05-06, T-07-10 | MS-2, MS-3, MS-4 |
| C3.6 | T-02-07, T-04-11, T-05-06, T-07-10 | MS-1, MS-2, MS-3, MS-4 |
| C3.7 | T-04-04, T-04-11, T-07-10, T-09-05 | MS-2, MS-4, MS-6 |
| C4.1 | T-05-07, T-05-08, T-06-01 | MS-3, MS-4 |
| C4.2 | T-02-07, T-05-08, T-05-09, T-06-01, T-07-11, T-07-15 | MS-1, MS-3, MS-4 |
| C4.3 | T-00-10, T-06-04, T-06-05, T-06-14, T-07-14, T-07-15, T-07-16, T-09-04 | MS-1, MS-4, MS-6 |
| C4.4 | T-00-10, T-06-07, T-06-14, T-07-16 | MS-1, MS-4 |
| C4.5 | T-06-05, T-06-06, T-07-16 | MS-4 |
| C4.6 | T-02-07, T-06-11, T-07-11 | MS-1, MS-4 |
| C4.7 | T-05-02, T-05-03 | MS-3 |
| C4.8 | T-02-07, T-07-05, T-07-11 | MS-1, MS-4 |
| C5.1 | T-06-08, T-07-05, T-07-12 | MS-4 |
| C5.2 | T-06-08 | MS-4 |
| C5.3 | T-06-09, T-07-06 | MS-4 |
| C5.4 | T-06-10, T-07-06 | MS-4 |
| C5.5 | T-06-10, T-06-15, T-07-06, T-07-12 | MS-4 |
| C6.1 | T-08-02, T-08-03 | MS-7 |
| C6.2 | T-08-01, T-08-04 | MS-7 |
| C6.3 | T-08-01 | MS-7 |
| C6.4 | T-08-02 | MS-7 |
| C6.5 | T-08-01 | MS-7 |
| C7.1 | T-00-08, T-04-06, T-07-01, T-07-07, T-09-08 | MS-1, MS-2, MS-4, MS-6 |
| C7.2 | T-05-07, T-06-12, T-07-07 | MS-3, MS-6 |
| C7.3 | T-04-12, T-07-07, T-09-09 | MS-6 |
| C7.4 | T-04-01, T-09-10 | MS-2, MS-6 |
| C8.1 | T-06-13, T-07-17 | MS-8 |
| C8.2 | T-06-13, T-07-17, T-09-12 | MS-8 |
| C9.1 | T-10-02, T-10-03 | MS-7, MS-8 |
| C9.2 | T-09-11, T-10-03 | MS-8 |
| C10.1 | T-07-19 | MS-8 |
| C10.2 | T-01-05, T-02-03, T-02-10 | MS-0 |
| BR-01 | T-00-09, T-00-10, T-06-07, T-06-14, T-07-11 | MS-1, MS-4 |
| BR-02 | T-06-08 | MS-4 |
| BR-03 | T-05-08 | MS-3 |
| BR-04 | T-06-06 | MS-4 |
| BR-05 | T-04-06 | MS-2 |
| BR-06 | T-04-10 | MS-2 |
| BR-07 | T-04-04, T-05-08, T-07-15 | MS-2, MS-3, MS-4 |
| BR-08 | T-00-09, T-04-01 | MS-1, MS-2 |
| TR-01 | T-05-11 | MS-3 |
| TR-02 | T-05-03 | MS-3 |
| TR-03 | T-04-11 | MS-2 |
| TR-04 | T-00-07, T-04-03, T-09-05 | MS-1, MS-2, MS-6 |
| AI-01 | T-05-04 | MS-3 |
| AI-02 | T-00-06, T-04-03, T-05-05 | MS-1, MS-2, MS-3 |
| AI-03 | T-05-06 | MS-3 |
| AI-04 | T-00-06, T-05-08 | MS-1, MS-3 |
| AI-05 | T-05-09 | MS-3 |
| AI-06 | T-05-08, T-09-06 | MS-3, MS-7 |
| AI-07 | T-05-08 | MS-3 |
| AI-08 | T-05-09 | MS-3 |
| AI-09 | T-05-10 | MS-3 |
| AI-10 | T-00-04, T-05-10, T-05-14 | MS-1, MS-3, MS-9 |
| AI-11 | T-05-02, T-05-11, T-09-06 | MS-3, MS-7 |
| AI-12 | T-00-02, T-05-05, T-11-04 | MS-1, MS-3 |
| AI-13 | T-05-13, T-09-07 | MS-7 |
| AI-14 | T-05-02, T-09-07 | MS-3, MS-7 |
| AI-15 | T-05-02 | MS-3 |
| AI-16 | T-05-08, T-11-05 | MS-3, MS-9 |
| AI-17 | T-00-04, T-05-10 | MS-1, MS-3 |
| AI-18 | T-00-04, T-01-09, T-05-10 | MS-0, MS-1, MS-3 |
| N1 | T-02-02, T-11-05 | MS-0, MS-9 |
| N2 | T-11-05 | MS-9 |
| N3 | T-11-08 | MS-4 |
| N4 | T-11-09 | MS-9 |
| N5 | T-11-06, T-11-07 | MS-2 |
| N6 | T-01-03, T-11-02, T-11-08 | MS-0, MS-4 |
| N7 | T-00-03, T-11-06 | MS-1, MS-2 |
| N8 | T-01-08, T-11-01 | MS-0, MS-2 |
| N9 | T-04-07, T-11-03 | MS-2 |
| N10 | T-01-08 | MS-0 |
| N11 | T-01-05, T-02-02, T-02-03, T-02-06, T-02-08, T-02-09, T-03-04, T-11-10 | MS-0, MS-1, MS-2, MS-9 |
| N12 | T-02-10, T-07-18 | MS-0, MS-4 |
| N13 | T-01-01, T-01-03, T-01-04, T-01-10 | MS-0 |
| N14 | T-01-08 | MS-0 |
| SEC-01 | T-00-08 | MS-1 |
| SEC-02 | T-06-14, T-09-03 | MS-4, MS-6 |
| SEC-03 | T-00-02, T-01-08, T-11-07, T-11-15 | MS-0, MS-1, MS-2, MS-11 |
| SEC-04 | T-11-11 | MS-9 |
| SEC-05 | T-11-02 | MS-0 |
| SEC-06 | T-03-05, T-09-03 | MS-2, MS-6 |
| UX-01 | T-02-01, T-02-04, T-02-06, T-02-13, T-03-04 | MS-0, MS-1, MS-2 |
| UX-02 | T-02-05, T-02-09 | MS-1 |
| UX-03 | T-02-07 | MS-1 |
| UX-04 | T-02-01, T-02-08 | MS-0, MS-1 |
| UX-05 | T-02-11, T-02-12, T-02-14, T-02-15 | MS-1, MS-4, MS-9 |
| UX-06 | T-00-05 | MS-1 |
| X1 | T-01-06, T-05-01, T-10-01 | MS-0, MS-2, MS-3 |
| X2 | T-01-08, T-11-06, T-11-07 | MS-0, MS-2 |
| X3 | T-11-08, T-11-09 | MS-4, MS-9 |
| X4 | T-01-08 | MS-0 |
| X5 | T-11-05 | MS-9 |
| X6 | T-11-11 | MS-9 |
| X7 | T-05-10, T-05-14 | MS-3, MS-9 |
| X8 | T-11-13 | MS-9 |
| X9 | T-11-13 | MS-9 |
| X10 | T-11-12 | MS-10 |
| X11 | T-00-11, T-11-14 | MS-0, MS-5 |
| X12 | T-11-14, T-11-15 | MS-0, MS-11 |
