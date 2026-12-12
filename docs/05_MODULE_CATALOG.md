# 05 · Module Catalog

Status: Draft v0.1. Module boundaries follow RFP Figure 2 (core platform boxes and AI service boxes), refined by TR §73–§78. Each module owns its data; others use its public interface or its events (doc 04 §4).

**Overview**

| ID | Module | Container | RFP Fig. 2 box | Capabilities | Priority |
|---|---|---|---|---|---|
| M01 | identity-access | core-api (+ Keycloak) | Identity & tenancy | C1 | P0 |
| M02 | establishments | core-api | Employers & vacancies | C1 (activation), C3 | P0 |
| M03 | candidates | core-api | Profiles & CVs | C2 | P0 |
| M04 | vacancies | core-api | Employers & vacancies | C3 | P0 |
| M05 | reference-data | core-api | (data layer: taxonomy) | C3, C2, C8 | P0 |
| M06 | matching | core-api | Matching orchestration | C4 | P0 |
| M07 | review | core-api | Review & approval | C4 | P0 |
| M08 | pipeline | core-api | Pipeline state machine | C5 | P0 |
| M09 | privacy | core-api | Consent & data rights | C7 | P0 |
| M10 | notifications | core-api workers | Notifications | C9 (+ C1 account email) | P1 (P0 parts) |
| M11 | reporting | core-api | Reporting & indicators | C6 | P0 |
| M12 | audit | core-api | Audit events | C7 | P0 |
| M13 | skills-gap | core-api | — | C8 | P1 |
| M14 | integration-ports | core-api | Adapters | X1 | P0 |
| A01 | ingestion | ai-service | Document parsing | C2 | P0 |
| A02 | pii-masking | ai-service | PII masking | C4 (4.6) | P0 |
| A03 | extraction | ai-service | Skill extraction & taxonomy mapping | C2, C3 | P0 |
| A04 | embeddings | ai-service | Embeddings | C4 | P0 |
| A05 | matcher | ai-service | Hybrid matcher & composite score | C4, C8 | P0 |
| A06 | explanations | ai-service | Explanations | C4 | P0 |
| A07 | model-gateway | ai-service | Model gateway | C4 (4.6) | P0 |
| A08 | evaluation | ai-service | (evaluation harness) | C02, C03, X7 | P0 |
| F01 | web | web | Seeker app · Employer app · Reviewer console · Admin console | B2–B6, C10 | P0 |
| F02 | ui (design system) | package | — | B1 | P0 |
| P01 | platform | infra | Edge, KMS, CI/CD, IaC, observability | X2, X3, X9 | P0 |

---

## M01 · identity-access (الهوية والصلاحيات)

| Aspect | Definition |
|---|---|
| Purpose | Establish who the user is, what role they hold, and which establishment/vacancies they may act on |
| Responsibilities | OIDC integration with Keycloak; invitation issue/accept; role grants; permission matrix; tenant context per request; session policy; admin TOTP enforcement |
| Capabilities | OTP login (SMS, email fallback), four roles, permission guard, RLS session context, invitations, role-change audit |
| Roles | All (self); admin manages |
| Inputs | OIDC tokens; invitation tokens; admin role-grant commands |
| Outputs | `RequestContext {userId, role, establishmentId?, assignedVacancyIds?}`; events `user.invited`, `user.activated`, `role.granted/revoked` |
| Dependencies | Keycloak; M14 SmsPort/EmailPort (via Keycloak SPI or Core callback); M12 |
| Data ownership | `user`, `user_membership`, `role_assignment`, `invitation` (Keycloak owns credentials/OTP state) |
| Interfaces | SH-01–SH-05, SH-07, AD-03 |
| APIs | `/v1/me`, `/v1/invitations`, `/v1/admin/users` |
| MVP | Everything above |
| Future | National identity federation (IdentityVerificationPort), SSO for establishments, delegated authority verification |

## M02 · establishments (المنشآت)

| Aspect | Definition |
|---|---|
| Purpose | Represent tenants and their lifecycle |
| Responsibilities | Registration, profile, economic activity, activation/suspension by admin, establishment users, establishment admin flag |
| Roles | Employer (own), admin (all) |
| Inputs | Registration form; admin activation decisions |
| Outputs | `establishment.registered/activated/suspended` |
| Dependencies | M01, M05 (economic activities), M12 |
| Data ownership | `establishment`, `establishment_profile` |
| Interfaces | EM-01, EM-02, EM-12, EM-13, AD-02 |
| APIs | `/v1/establishments`, `/v1/admin/establishments` |
| MVP | Registration via invitation, manual admin activation |
| Future | Registry verification (EstablishmentRegistryPort), subscriptions (out of scope) |

## M03 · candidates (ملف الباحث)

| Aspect | Definition |
|---|---|
| Purpose | Build the seeker's skill profile from consented CV processing and manual entry |
| Responsibilities | Profile (preferences, experience, qualifications, languages); CV upload via presigned URL; processing status; receive extraction results; candidate skill CRUD with provenance; emit rematch triggers |
| Roles | Seeker (own); reviewer (read for assigned matches); employer (minimized read for approved candidates) |
| Inputs | Manual entry; CV file; AI extraction callbacks |
| Outputs | `cv.uploaded`, `candidate.skills_changed`, `candidate.profile_changed` |
| Dependencies | M09 (consent guard), M05 (skill search), M14 (storage), M12 |
| Data ownership | `candidate_profile`, `person_identity` (encrypted), `cv_document`, `candidate_skill`, `experience`, `qualification`, `language_skill` |
| Interfaces | SK-02–SK-05, RV-03, EM-08 |
| APIs | `/v1/me/profile`, `/v1/me/cv`, `/v1/me/skills` |
| MVP | All above; qualifications self-declared (not verified) |
| Future | Verified credentials via QualificationVerificationPort (after agreements) |

## M04 · vacancies (الوظائف وتصنيفها)

| Aspect | Definition |
|---|---|
| Purpose | Turn an employer need into a structured, classified, matchable vacancy |
| Responsibilities | Vacancy CRUD and lifecycle; request skill extraction; employer skill confirmation; classification card (occupation suggestion → employer confirmation; job family derived; level; establishment context from M02); localization tag derivation |
| Roles | Employer (own); admin (read); reviewer (read assigned) |
| Inputs | Vacancy form; AI extraction results; M05 reference data |
| Outputs | `vacancy.published/paused/closed`, `vacancy.ready_for_matching` (published + skills confirmed + classification confirmed) |
| Dependencies | M02, M05, M14 (AI client), M12 |
| Data ownership | `vacancy`, `vacancy_skill`, `vacancy_classification`, `vacancy_status_history` |
| Interfaces | EM-04–EM-07 |
| APIs | `/v1/vacancies…` |
| MVP | All above (classification card and tag are P0 (+)) |
| Future | HR system upload (bulk), occupied-position inventory for A–E tier 1 |

## M05 · reference-data (البيانات المرجعية)

| Aspect | Definition |
|---|---|
| Purpose | Versioned taxonomy and lookup data so that adding a job family is a data change |
| Responsibilities | Import/version occupations, job families, skills (+ skill embeddings via A04), economic activities, localization decisions (with source and update date), consent purposes, pathway catalogue (P1); search APIs |
| Roles | All read; admin write |
| Inputs | Import files (A2 deliverable), admin edits |
| Outputs | `taxonomy.version_published` (triggers re-embedding of skills) |
| Dependencies | M12; A04 for skill vectors (stored by M06 in `core.skill_embeddings` beside the other vectors, so M06 never queries M05 tables; T-05-07) |
| Data ownership | `ref.*` |
| Interfaces | AD-05, AD-12; pickers in EM-05/06, SK-05 |
| APIs | `/v1/reference/*`, `/v1/admin/reference/*` |
| MVP | Priority job families per A2; manual localization-decision table with owner |
| Future | Automated sync with official classification sources (after agreements) |

## M06 · matching (تنسيق المطابقة)

| Aspect | Definition |
|---|---|
| Purpose | Trigger, track and store explainable match runs; derive offer-readiness |
| Responsibilities | Idempotent match-run orchestration (on vacancy ready, profile change, config change, reviewer request); job dispatch to A05 via outbox; persist results, components, reasons, versions; apply preserved overrides (from M07) to final ranking; create `matched` applications (via M08 interface); compute readiness signal; manage scoring configurations (versions) |
| Roles | System, reviewer (trigger rerun), admin (configs) |
| Inputs | Domain events; AI callbacks |
| Outputs | `match_run.completed`, readiness updates |
| Dependencies | M03, M04, M07 (overrides), M08, M14 (AI client), M12 |
| Data ownership | `match_run`, `match_result`, `match_reason`, `scoring_config`, `readiness_signal` |
| Interfaces | RV-02, RV-03, EM-07 (readiness), AD-06, AD-07 |
| APIs | `/v1/vacancies/{id}/match-runs`, `/v1/admin/scoring-configs` |
| MVP | All above; display cap configurable (OD-02) |
| Future | Rollback of configs (OD-12), webhook `match.generated` |

**Readiness rule (tier 0, TR §28)** `[CONFIRMED concept; thresholds OPEN]`: *ready* = ≥ N approved candidates meeting all required skills; *near* = best approved candidates miss ≤ k required skills; *gap* = no candidate near. N, k set by admin config.

## M07 · review (المراجعة والاعتماد)

| Aspect | Definition |
|---|---|
| Purpose | Make human approval the only path to an employer |
| Responsibilities | Reviewer assignment (per vacancy or job family); review queue with SLA timers; decisions (approve, remove, reorder, add from pool) with mandatory reason; override store preserved across reruns; shortlist publication command (transitions applications to `approved_shared`); decision history |
| Roles | Reviewer (assigned), admin (assignments, read) |
| Inputs | Match results; reviewer commands |
| Outputs | `shortlist.published`, `review.decision_recorded`, `override.created` |
| Dependencies | M06, M08, M01 (assignment scope), M12 |
| Data ownership | `review_assignment`, `review_decision`, `review_override` |
| Interfaces | RV-01–RV-06, AD-04 |
| APIs | `/v1/reviews…`, `/v1/admin/review-assignments` |
| MVP | All above; assignment configurable to platform or establishment reviewers (OD-01) |
| Future | Override bias review dashboard, appeal handling (OD-11) |

## M08 · pipeline (مسار الترشيح)

| Aspect | Definition |
|---|---|
| Purpose | Track every candidate–vacancy application through eight statuses |
| Responsibilities | Application aggregate with state machine; transition commands with role checks and reason codes; interviews (slots proposed by employer, confirmed by candidate, outcome); offers (issue, accept/reject); joining confirmation; immutable pipeline events |
| Roles | Employer, seeker, reviewer (`matched→…`), admin (close for data-rights) |
| Inputs | Commands; `shortlist.published` |
| Outputs | `application.status_changed` (feeds notifications, reporting) |
| Dependencies | M07, M12, M10 |
| Data ownership | `application`, `pipeline_event`, `interview`, `interview_slot`, `offer`, `joining` |
| Interfaces | EM-07–EM-11, SK-06–SK-10 |
| APIs | `/v1/applications…`, `/v1/interviews`, `/v1/offers`, `/v1/joinings` |
| MVP | All above |
| Future | Post-joining follow-up at 90 days / 6 / 12 / 24 months (TR §25, first release after acceptance); calendar integration (out of scope) |

## M09 · privacy (الموافقات وحقوق البيانات)

| Aspect | Definition |
|---|---|
| Purpose | Make consent and data rights enforceable in code |
| Responsibilities | Consent purposes and versioned texts; grant/withdraw; consent guard API used by other modules and in AI job preconditions; withdrawal propagation (≤ 24 h SLA, monitored); data-subject requests lifecycle; deletion saga across stores; retention jobs (periods from DPIA) |
| Roles | Seeker (own), admin (DSR handling, purpose texts) |
| Inputs | Seeker commands; admin actions; scheduler |
| Outputs | `consent.granted/withdrawn`, `dsr.*`, `deletion.completed` |
| Dependencies | M12, M03, M06, A04 (purge), M14 (storage) |
| Data ownership | `consent_purpose`, `consent_purpose_version`, `consent_record`, `data_subject_request`, `deletion_job` |
| Interfaces | SK-01, SK-12, SK-13, AD-08, AD-09 |
| APIs | `/v1/me/consents`, `/v1/me/data-requests`, `/v1/admin/data-requests`, `/v1/admin/consent-purposes` |
| MVP | All above |
| Future | Employer-side data processing agreements tooling |

**Initial consent purposes** `[RECOMMENDED; texts approved via DPIA]`: `cv_processing` (parse and extract), `matching` (include in candidate pool and share with reviewers), `share_with_employer` (after approval) — or merged into `matching` per legal advice — `notifications_sms`, `notifications_email`.

## M10 · notifications (الإشعارات)

| Aspect | Definition |
|---|---|
| Purpose | Deliver account and pipeline messages through consented channels |
| Responsibilities | Template registry (ar/en, versioned, admin-editable); render with ICU plurals; consent and preference check; dispatch via SmsPort/EmailPort; retries; delivery metrics (p95 ≤ 5 min) |
| Roles | Admin (templates); recipients |
| Inputs | Domain events (`application.status_changed`, `shortlist.published`, interview/offer events) |
| Outputs | Delivery records |
| Dependencies | M09, M14, M12 |
| Data ownership | `notification_template`, `notification` |
| Interfaces | SH-06 (preferences), AD-11 |
| MVP | P0: account emails, OTP (via IdP). P1: pipeline notifications and template editor |
| Future | In-app notification center (proposed) |

## M11 · reporting (التقارير والمؤشرات)

| Aspect | Definition |
|---|---|
| Purpose | Six reproducible indicators from events, plus AI monitoring views |
| Responsibilities | Materialized views over event tables refreshed ≤ 15 min; filters (establishment, job family, period, localization tag); freshness stamp; CSV export; reconciliation queries; AI monitoring aggregates (override rate, confidence, drift, cost) from A08 |
| Roles | Employer (own establishment), admin (all) |
| Dependencies | Reads `pipeline_event`, `vacancy_status_history`, `review_decision`, A08 metrics tables |
| Data ownership | `reporting.*` views (derived; no source of truth) |
| Interfaces | EM-03, AD-01, AD-07 |
| APIs | `/v1/reports/indicators(.csv)`, `/v1/admin/ai-monitoring` |
| MVP | All above |
| Future | Data warehouse (TR §154), A–E reports |

## M12 · audit (سجل التدقيق)

| Aspect | Definition |
|---|---|
| Purpose | Tamper-evident record of every consequential action |
| Responsibilities | `AuditWriter` API (transactional); hash chain; daily verification and anchoring; read/search API for admins; export for investigations |
| Roles | Admin (read/verify only) |
| Dependencies | none (lowest layer) |
| Data ownership | `audit.audit_event` |
| Interfaces | AD-10, RV-06 (filtered view of own decisions) |
| APIs | internal writer; `/v1/admin/audit` |
| MVP | All above |
| Future | External anchoring/notarization (optional) |

## M13 · skills-gap (فجوة المهارات) · P1

| Aspect | Definition |
|---|---|
| Purpose | Show missing required skills per candidate–vacancy pair and at least one approved pathway |
| Responsibilities | Compute gap from confirmed skills vs confirmed required skills; select pathways from catalogue by skill; expose to seeker and reviewer |
| Dependencies | M06 results, M05 catalogue |
| Data ownership | derived; `skill_gap` cache |
| Interfaces | SK-11, RV-03 |
| MVP (P1) | Gap + pathway; no LMS, no enrollment |
| Future | Training partner integration |

## M14 · integration-ports (منافذ التكامل)

| Aspect | Definition |
|---|---|
| Purpose | Keep every external dependency replaceable |
| Responsibilities | Port interfaces and adapters: SMS, email, object storage, AI service client, analytics export; stub ports for future government/HR systems; adapter health checks |
| Data ownership | none (config only) |
| MVP | Real adapters for SMS, email, storage, AI client; stubs for future ports |
| Future | Anti-corruption layer when first external system is approved |

---

## A01 · ingestion
Purpose: turn uploaded files into text safely. Responsibilities: fetch from object storage, call malware scan (refuse on detection), extract DOCX/PDF text, detect scanned pages and run OCR (Arabic + English), normalize Arabic (alef/yaa/taa marbuta variants, tatweel, diacritics) while preserving the original for evidence spans, language detection per segment. Output: normalized text with offsets map. MVP: all. Future: more formats.

## A02 · pii-masking
Purpose: guarantee no identifiers reach a model. Responsibilities: detect and replace names, phone numbers (Saudi formats), emails, national/iqama IDs, addresses, URLs, dates of birth, photos references; reversible mapping kept in-process only; verifier used by A07. Evidence: 100 % pass on independent test set (AI-14/C4.7).

## A03 · extraction
Purpose: skills and vacancy structure. Responsibilities: candidate skill extraction (LLM with constrained JSON schema + taxonomy candidate retrieval → mapping to `skill_id`, span, confidence); vacancy extraction (required vs preferred, job family/occupation suggestion, level); prompt templates versioned in registry; injection defences. Output schema-validated or job fails with a reviewable error.

## A04 · embeddings
Purpose: vector representations. Responsibilities: embed profiles (from confirmed skills + masked experience summaries), vacancies, taxonomy skills; write to pgvector; purge on withdrawal/deletion; re-embed on model change (versioned).

## A05 · matcher
Purpose: hybrid matching and the composite score. Responsibilities: hard filters (location, experience, qualification, required certification, localization eligibility when configured) with per-filter logging; semantic recall (HNSW top-K); composite score = Σ wᵢ·componentᵢ over the five RFP components; deterministic ordering with tie-breakers; allow-listed features only (no protected attributes); gap computation for M13. Output: ranked results with components, filters applied, versions.

## A06 · explanations
Purpose: ≥ 3 readable reasons grounded in evidence. Responsibilities: generate reason codes from score components (e.g. `REQ_SKILL_MATCHED{skill, evidence}`, `REQ_SKILL_MISSING{skill}`, `EXPERIENCE_RELEVANT{years, occupation}`, `LANGUAGE_FIT{lang}`); render bilingual text from templates; optional LLM rephrasing constrained to the codes, validated so no skill outside the profile is cited (AI-05). The LLM never changes order (BR-03).

## A07 · model-gateway
Purpose: single egress to models. Responsibilities: provider adapters (Option A/B), masking verification before every call, per-request and monthly cost caps (alert 80 %, hard stop 100 % with graceful fallback: queue + reviewer notice), model/prompt version tagging, latency/cost metrics, failover, no-training flags. No PII in gateway logs.

## A08 · evaluation
Purpose: prove quality. Responsibilities: dataset manifest (dev/test split, frozen test held by Client), annotation guideline and tool support, metrics (P@5, NDCG@10, extraction F1 per language and job family, latency, cost/match, exposure gap, masking rate), CI regression job, model registry, monitoring jobs (override rate, confidence, drift) with alerts.

---

## F01 · web
Purpose: the four experiences in one Next.js app (ADR-003). Route groups: `(public)`, `(auth)`, `(seeker)`, `(employer)`, `(reviewer)`, `(admin)`. Server components fetch Core API with the user token; role-based middleware redirects; Arabic default with `<html lang="ar" dir="rtl">` from first byte; English via locale segment. Screens: doc 11. MVP: Arabic all screens; English for seeker/employer (C10, P1) — framework P0.

## F02 · ui (design system)
Purpose: one RTL-first component library (doc 10). Tokens, primitives (Radix-based, owned code), patterns (reason card, status timeline, readiness badge, evidence drawer, data table), Storybook in ar/en, a11y tests. Handover: Figma + code (UX-04).

## P01 · platform
Purpose: environments and operations. IaC (OpenTofu), CI/CD, edge (WAF/CDN), KMS, backups/PITR, observability (OTel), runbooks, restore drills, SBOM and license scans.

---

## Dependency rules (enforced in CI)

1. `domain` code imports nothing from NestJS or infrastructure.
2. A module imports another module only via its `index.ts` public API.
3. No module queries another module's tables; reporting reads views only.
4. Only M14 and A07 talk to external services.
5. Only A07 talks to models.
6. M12 depends on nothing; everything may depend on M12.
