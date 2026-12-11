# 04 · System Architecture

Status: Draft v0.1 for Gate 1 discussion. Baseline = RFP §4 reference architecture (`[CONFIRMED]` as baseline; RFP §4 says it is finalized at Gate 1). Additions are `[RECOMMENDED]` and recorded as ADRs in `06_ARCHITECTURE_DECISIONS.md`.

## 1. Architectural drivers

| Driver | Source | Architectural consequence |
|---|---|---|
| Human approval before any employer visibility | BR-01, C4 | Shortlist publication is a single command in the Review module; employer read models only include `approved_shared+` applications; enforced in API **and** RLS view |
| Reproducible, explainable ranking | BR-03, RFP §4.1 | Deterministic scorer in AI service; every MatchResult stores input IDs, config version, model versions |
| Tenant isolation | C1 | `establishment_id` on all tenant rows; PostgreSQL RLS + API tenant guard; negative tests |
| Consent-gated processing | BR-05, C7 | Consent guard before CV storage/processing; AI jobs carry a consent assertion; withdrawal event purges pool |
| Residency & masking | N7, RFP §4.9 | Everything in one in-Kingdom region; single model gateway is the only egress to models; masking check enforced there |
| Small team, 37-week plan | RFP §4.1, TR §154 | Modular monolith + one AI service; no microservices, no Kubernetes unless measured need |
| Replaceability | RFP §4.1, §13 | Ports & adapters for SMS, email, OCR, malware scan, models, storage, future gov systems |
| Auditability | BR-08, C7 | Hash-chained append-only audit store written transactionally via outbox |

## 2. System context (C4 level 1)

```mermaid
flowchart TB
    seeker(["Job seeker<br/>الباحث عن عمل"])
    employer(["Employer user<br/>ممثل المنشأة"])
    reviewer(["Reviewer<br/>المختص"])
    admin(["Platform admin<br/>المشرف"])
    bi(["Client BI / analysts<br/>(read-only exports)"])

    subgraph KSA["In-Kingdom cloud region (single region)"]
        mk["MAKANNA platform"]
    end

    sms["SMS gateway<br/>(licensed, registered sender ID)"]
    mail["Transactional email service"]
    llm["Language & embedding models<br/>(self-hosted A / in-Kingdom managed B)"]
    future["Future external systems<br/>(gov / HR) — ports only, no connection"]

    seeker --> mk
    employer --> mk
    reviewer --> mk
    admin --> mk
    mk --> bi
    mk --> sms
    mk --> mail
    mk -->|"model gateway only<br/>masked text"| llm
    mk -.->|"adapter ports<br/>(design only in MVP)"| future
```

## 3. Containers (C4 level 2)

```mermaid
flowchart TB
    subgraph Edge["Edge"]
        waf["WAF · CDN · TLS 1.2+ · rate limiting · bot protection"]
    end

    subgraph Pres["Presentation"]
        web["web (Next.js, TypeScript)<br/>4 experiences: seeker · employer · reviewer · admin<br/>SSR, Arabic RTL first, next-intl"]
    end

    idp["Identity provider<br/>Keycloak (OIDC)<br/>SMS OTP authenticator · admin TOTP · sessions"]

    subgraph Core["Core platform — modular monolith (NestJS)"]
        api["REST API /v1 (OpenAPI 3)"]
        workers["Background workers<br/>outbox relay · schedulers · notifications · MV refresh"]
    end

    subgraph AI["AI service (Python, FastAPI)"]
        aiapi["Internal REST API"]
        aiw["Async workers (job queue)"]
        gw["Model gateway<br/>masking check · versions · cost caps · failover"]
    end

    subgraph Data["Data layer (encrypted, KMS)"]
        pg[("PostgreSQL 16 + pgvector<br/>schemas: core · ref · audit · reporting")]
        valkey[("Valkey<br/>cache · job queues · rate limits")]
        obj[("Object storage (S3 API)<br/>CV files encrypted")]
    end

    scan["Malware scan (ClamAV)"]
    ocr["OCR engine (self-hosted)"]
    models["LLM + embedding models<br/>(Option A/B)"]
    sms["SMS adapter target"]
    mail["Email adapter target"]
    otel["Observability<br/>OpenTelemetry → logs · metrics · traces · alerts"]

    waf --> web
    waf --> api
    web -->|"OIDC code + PKCE"| idp
    web -->|"REST JSON (BFF via server components / route handlers)"| api
    api --> idp
    api --> pg
    api --> valkey
    api --> obj
    workers --> pg
    workers --> valkey
    workers --> sms
    workers --> mail
    workers -->|"job dispatch (outbox)"| aiapi
    aiapi --> aiw
    aiw --> scan
    aiw --> ocr
    aiw --> gw
    gw --> models
    aiw --> pg
    aiw --> obj
    aiw -->|"job completion callback"| api
    idp --> sms
    idp --> mail
    Core -.-> otel
    AI -.-> otel
```

| Container | Technology (baseline) | Responsibility | Scales by |
|---|---|---|---|
| `web` | Next.js (App Router), React, TypeScript | Four role experiences; SSR for public/auth pages; i18n; calls Core API server-side with the user's access token | Horizontal replicas |
| `idp` | Keycloak | OIDC, SMS OTP (custom authenticator using Core's SMS port or its own SPI), email fallback, admin TOTP, sessions, brute-force protection | Replicas + shared DB |
| `core-api` | NestJS modular monolith | All business modules M01–M14 behind one REST API | Horizontal replicas (stateless) |
| `core-workers` | Same codebase, worker entrypoint | Outbox relay, schedulers (rematch, retention, MV refresh, audit chain verification), notification sending | Replicas per queue |
| `ai-api` | FastAPI | Accepts jobs (parse, extract, embed, match, explain, evaluate); reports status | Replicas |
| `ai-workers` | Python async workers on Valkey queue | Executes AI jobs; writes results | Replicas; GPU nodes only if Option A |
| `model-gateway` | Python module inside AI service (library + sidecar-free) | Single egress to models; masking verification; cost metering & caps; model/prompt version tagging | With AI workers |
| PostgreSQL | 16+ with pgvector (HNSW) | Transactions, vectors, RLS, audit schema, reporting MVs; read replica for reporting | Vertical first, read replica |
| Valkey | Redis-compatible | BullMQ queues (core), AI job queue, cache, rate limiting | Single primary + replica |
| Object storage | S3-compatible | Encrypted CV files, exports; presigned short-lived URLs | Managed |

## 4. Application layers

| Layer | Contents | Rule |
|---|---|---|
| Presentation | `apps/web` route groups per experience; `packages/ui` design system | No business rules; only view logic and form validation shared from `packages/contracts` |
| API | NestJS controllers per module; DTOs generated from/validated against OpenAPI | Thin; authorize, validate, delegate |
| Application | Command/query handlers per module (use cases) | Transaction boundary; emits domain events to outbox; calls AuditWriter |
| Domain | Entities, value objects, state machines (pipeline, vacancy lifecycle), policies | Framework-free TypeScript; 100 % unit-tested state machines |
| Infrastructure | Repositories (Drizzle), adapters (SMS, email, storage, AI client) | Implements ports declared in domain/application |

Module boundary rules (TR §152 "bounded domains"): a module owns its tables; other modules access it only through its exported application service interface or events, never by joining its tables. Enforced by `dependency-cruiser` rules in CI. Reporting is the one exception: it reads from event tables and read-only views designed for it.

## 5. Components (C4 level 3)

### 5.1 Core platform modules

```mermaid
flowchart LR
    subgraph core["core-api (NestJS)"]
        M01["M01 identity-access"]
        M02["M02 establishments"]
        M03["M03 candidates"]
        M04["M04 vacancies"]
        M05["M05 reference-data"]
        M06["M06 matching"]
        M07["M07 review"]
        M08["M08 pipeline"]
        M09["M09 privacy"]
        M10["M10 notifications"]
        M11["M11 reporting"]
        M12["M12 audit"]
        M13["M13 skills-gap (P1)"]
        M14["M14 integration-ports"]
    end
    M02 --> M01
    M03 --> M09
    M03 --> M05
    M04 --> M02
    M04 --> M05
    M06 --> M03
    M06 --> M04
    M06 --> M14
    M07 --> M06
    M08 --> M07
    M10 --> M14
    M10 --> M09
    M13 --> M06
    M13 --> M05
    M11 -.->|"reads events/views"| M08
    M12 -.->|"called by all modules"| M01
```

Arrows mean "depends on the public interface of". M12 audit and M01 tenant context are cross-cutting and used by all modules (not drawn).

### 5.2 AI service components

```mermaid
flowchart LR
    subgraph ai["ai-service (Python)"]
        A01["A01 ingestion<br/>DOCX/PDF text, OCR"]
        A02["A02 pii-masking"]
        A03["A03 extraction<br/>skills→taxonomy, vacancy classification"]
        A04["A04 embeddings<br/>profile & vacancy vectors"]
        A05["A05 matcher<br/>filters · recall · composite score"]
        A06["A06 explanations<br/>reason codes → text"]
        A07["A07 model-gateway"]
        A08["A08 evaluation<br/>harness · registry · monitoring"]
    end
    A01 --> A02 --> A03
    A03 --> A07
    A04 --> A07
    A06 --> A07
    A03 --> A04
    A05 --> A04
    A05 --> A06
    A08 --> A05
    A08 --> A03
```

## 6. API architecture

**Style.** REST + JSON, OpenAPI 3.1 contract-first (`packages/contracts/openapi/core.yaml`), URI versioning `/v1`, `Idempotency-Key` header on all POST commands that create or transition, cursor pagination, RFC 9457 problem details for errors with stable `code` values that the UI maps to bilingual messages. Commands that are not CRUD use `POST /resource/{id}:action` (e.g. `:publish`). `[CONFIRMED: RFP §4.3, TR §80]`

**Internal AI API.** Separate OpenAPI (`packages/contracts/openapi/ai.yaml`), reachable only on the private network with service credentials (mTLS or signed service token). Jobs are asynchronous: `POST /jobs/{type}` → `202 {job_id}`; completion via callback to `POST /internal/v1/ai-jobs/{job_id}/result` on Core (signed), with polling fallback.

### 6.1 API families (core)

| Family | Module | Key endpoints (indicative) | Roles |
|---|---|---|---|
| `/v1/auth`, `/v1/me` | M01 | session info, `GET /me`, language & calendar preferences | all |
| `/v1/invitations` | M01, M02 | create (admin/establishment admin), accept | admin, employer-admin, invitee |
| `/v1/establishments` | M02 | register, get, update, `:activate`, `:suspend`, users | employer, admin |
| `/v1/me/profile`, `/v1/me/cv`, `/v1/me/skills` | M03 | profile CRUD, presigned upload, processing status, skills CRUD | seeker |
| `/v1/vacancies` | M04 | CRUD, `:publish`, `:pause`, `:close`, `/skills`, `/skills:confirm`, `/classification` | employer, admin (read) |
| `/v1/reference/*` | M05 | occupations, job families, skills search, localization decisions | all (read), admin (write via `/v1/admin/reference`) |
| `/v1/vacancies/{id}/match-runs` | M06 | trigger (system/reviewer), list, results with reasons | reviewer, admin |
| `/v1/reviews` | M07 | queue, `/{vacancyId}/decisions` (approve/remove/reorder/add), `:publish-shortlist`, history | reviewer |
| `/v1/applications` | M08 | list (role-scoped), `/transitions`, interviews, offers, joinings | employer, seeker |
| `/v1/me/consents`, `/v1/me/data-requests` | M09 | grant/withdraw, submit/track | seeker |
| `/v1/admin/*` | various | establishments, users, review assignments, reference, scoring configs, templates, audit, data requests, AI monitoring | admin |
| `/v1/reports` | M11 | indicators (JSON/CSV), filters | employer (own), admin |
| `/internal/v1/*` | M06, M03, M04 | AI job callbacks | ai-service only |

### 6.2 API and integration map

```mermaid
flowchart LR
    web["web"] -->|"/v1/* (user token)"| core["core-api"]
    core -->|"/jobs/* (service token)"| ai["ai-api"]
    ai -->|"/internal/v1/ai-jobs/* callback"| core
    core -->|"SmsPort"| smsA["SMS adapter"]
    core -->|"EmailPort"| mailA["Email adapter"]
    core -->|"ObjectStoragePort"| s3["S3-compatible store"]
    ai -->|"MalwareScanPort"| clam["ClamAV"]
    ai -->|"OcrPort"| ocr["OCR"]
    ai -->|"ModelPort via gateway"| models["LLM / embeddings"]
    core -->|"CSV + read-only API"| bi["Client analytics"]
    core -.->|"IdentityVerificationPort · EstablishmentRegistryPort · JobExchangePort (stubs)"| gov["Future systems"]
```

## 7. Data architecture

### 7.1 Domain model (conceptual)

```mermaid
classDiagram
    direction LR
    class Establishment { status: pending/active/suspended }
    class User { roles }
    class CandidateProfile
    class CvDocument { scan_status, parse_status }
    class CandidateSkill { taxonomy_id, source, span, confidence }
    class Vacancy { status: draft/published/paused/closed }
    class VacancySkill { importance: required/preferred, confirmed_at }
    class VacancyClassification { occupation, job_family, level, localization_tag }
    class MatchRun { config_version, model_versions, input_hash }
    class MatchResult { composite_score, components, rank }
    class MatchReason { code, params, evidence_ref }
    class ReviewDecision { action, reason, actor }
    class Application { status: 8 statuses }
    class PipelineEvent { from, to, reason_code, actor, at }
    class Interview
    class Offer
    class Joining
    class ConsentRecord
    class DataSubjectRequest
    class AuditEvent { prev_hash, hash }
    Establishment "1" --> "*" User
    Establishment "1" --> "*" Vacancy
    Vacancy "1" --> "*" VacancySkill
    Vacancy "1" --> "1" VacancyClassification
    CandidateProfile "1" --> "*" CvDocument
    CandidateProfile "1" --> "*" CandidateSkill
    CandidateProfile "1" --> "*" ConsentRecord
    Vacancy "1" --> "*" MatchRun
    MatchRun "1" --> "*" MatchResult
    MatchResult "1" --> "3..*" MatchReason
    MatchResult "1" --> "*" ReviewDecision
    MatchResult "0..1" --> "0..1" Application
    Application "1" --> "*" PipelineEvent
    Application "1" --> "*" Interview
    Application "1" --> "0..1" Offer
    Offer "1" --> "0..1" Joining
    CandidateProfile "1" --> "*" DataSubjectRequest
```

### 7.2 Entity relationship diagram (logical)

```mermaid
erDiagram
    ESTABLISHMENT ||--o{ USER_MEMBERSHIP : has
    USER ||--o{ USER_MEMBERSHIP : holds
    USER ||--o{ ROLE_ASSIGNMENT : granted
    ESTABLISHMENT }o--|| ECONOMIC_ACTIVITY : "activity (reporting only)"
    ESTABLISHMENT ||--o{ VACANCY : publishes
    VACANCY ||--|| VACANCY_CLASSIFICATION : "classified by"
    VACANCY_CLASSIFICATION }o--|| OCCUPATION : occupation
    OCCUPATION }o--|| JOB_FAMILY : family
    OCCUPATION ||--o{ LOCALIZATION_DECISION : "covered by"
    VACANCY ||--o{ VACANCY_SKILL : requires
    VACANCY_SKILL }o--|| SKILL : skill
    USER ||--o| CANDIDATE_PROFILE : owns
    CANDIDATE_PROFILE ||--o{ CV_DOCUMENT : uploads
    CANDIDATE_PROFILE ||--o{ CANDIDATE_SKILL : has
    CANDIDATE_SKILL }o--|| SKILL : skill
    CANDIDATE_PROFILE ||--o{ EXPERIENCE : has
    CANDIDATE_PROFILE ||--o{ QUALIFICATION : has
    CANDIDATE_PROFILE ||--o{ CONSENT_RECORD : grants
    CONSENT_RECORD }o--|| CONSENT_PURPOSE_VERSION : "text version"
    CANDIDATE_PROFILE ||--o| CANDIDATE_EMBEDDING : "vector (pgvector)"
    VACANCY ||--o| VACANCY_EMBEDDING : vector
    VACANCY ||--o{ MATCH_RUN : produces
    MATCH_RUN }o--|| SCORING_CONFIG : "uses version"
    MATCH_RUN ||--o{ MATCH_RESULT : ranks
    MATCH_RESULT ||--|{ MATCH_REASON : explains
    VACANCY ||--o{ REVIEW_ASSIGNMENT : "assigned to reviewer"
    MATCH_RESULT ||--o{ REVIEW_DECISION : reviewed
    VACANCY ||--o{ REVIEW_OVERRIDE : "preserved overrides"
    MATCH_RESULT ||--o| APPLICATION : becomes
    APPLICATION ||--o{ PIPELINE_EVENT : history
    APPLICATION ||--o{ INTERVIEW : schedules
    INTERVIEW ||--o{ INTERVIEW_SLOT : offers
    APPLICATION ||--o| OFFER : "results in"
    OFFER ||--o| JOINING : "followed by"
    VACANCY ||--o| READINESS_SIGNAL : indicator
    CANDIDATE_PROFILE ||--o{ DATA_SUBJECT_REQUEST : submits
    PATHWAY_CATALOG_ITEM }o--o{ SKILL : develops
    NOTIFICATION_TEMPLATE ||--o{ NOTIFICATION : renders
    AUDIT_EVENT }o--|| AUDIT_EVENT : "prev_hash chain"
```

Key attribute rules:

- `VACANCY` has **no `sector` column**; sector for reporting = establishment economic activity (TR §77).
- `CANDIDATE_SKILL`: `taxonomy_version`, `skill_id`, `source ∈ {extracted, self_added, edited}`, `source_span`, `confidence`, `confirmed_by_candidate_at`.
- `MATCH_RESULT`: `composite_score`, `components jsonb` (5 components), `rank_system`, `rank_final`, `filters_applied jsonb`, `scoring_config_id`, `model_versions jsonb`, `input_hash`.
- `REVIEW_OVERRIDE` (per vacancy + candidate): `kind ∈ {removed, added, pinned_position}`, `reason`, `actor`, `created_at`, `active`. Applied after every rematch (BR-04).
- `APPLICATION.status` ∈ the eight statuses (doc 03 §5); `PIPELINE_EVENT` immutable.
- Personal identifiers (name, national ID if ever collected, phone, email) live in `core.person_identity` with column-level encryption (pgcrypto/app-level envelope encryption with KMS data keys) and are never joined into AI payloads.

### 7.3 Schemas and storage

| Schema | Contents | Access |
|---|---|---|
| `core` | Operational tables of M01–M10, M13 | `app_rw` role with RLS; tenant context via `SET LOCAL app.establishment_id`, `app.user_id`, `app.role` per transaction |
| `ref` | Taxonomy, occupations, job families, skills (+ embeddings), localization decisions, pathway catalogue; versioned | read for all, write for admin commands |
| `audit` | `audit_event` hash chain | INSERT only for `app_audit_writer`; no UPDATE/DELETE grants to anyone; trigger blocks modifications |
| `reporting` | Materialized views over `PIPELINE_EVENT`, `VACANCY` status history, `REVIEW_DECISION` | read for `app_reporting`; refreshed ≤ 15 min |
| `outbox` | Transactional outbox | core workers |

Vectors: `vector(d)` columns with HNSW indexes in `core.candidate_embedding` and `core.vacancy_embedding` (dimension fixed at Gate 1 by embedding model choice). Separate vector store only if measured scale demands it (RFP §4.8).

### 7.4 Data classification and lifecycle `[RECOMMENDED; final scheme OD-08]`

| Class | Examples | Controls |
|---|---|---|
| Restricted (personal) | Identity, contact, CV files and text, embeddings, consent, pipeline per person | Column encryption for direct identifiers; encrypted object storage; excluded from logs/analytics; RLS |
| Confidential (commercial) | Vacancies, establishment data | RLS per tenant |
| Internal | Match runs, scoring configs, model registry | Role-based |
| Reference/public | Taxonomy, pathway catalogue | — |

Deletion (C7.3) cascades through: DB rows, embeddings, object storage, caches (Valkey keys), search indexes; backups expire within retention window. Implemented as a `DeletionSaga` in M09 with per-store steps and a completion record.

## 8. Authentication and authorization

- **Authentication**: Keycloak realm `makanna`; OIDC Authorization Code + PKCE from `web`. Seekers and employers: phone + SMS OTP (6 digits, ≤ 5 min, 5 attempts → 15-min lockout, resend 60 s), email OTP fallback. Admins: OTP + mandatory TOTP. Reviewers: OTP (TOTP recommended, OD). Token rotation, refresh token reuse detection. Idle timeout 30 min (admin 15 min) enforced by IdP session settings and client-side idle watcher. `[CONFIRMED: C1]`
- **Roles** (realm roles): `seeker`, `employer`, `reviewer`, `admin`. Roles are granted by admins or via invitation type, never self-selected (SEC-06).
- **Authorization model**: RBAC + attribute checks. `@Permission('vacancy.publish')` guard on each handler maps to a permission matrix (`packages/contracts/permissions.ts`); attribute policies check tenant (`establishment_id`), ownership (seeker's own records) and assignment (reviewer assigned to vacancy). The matrix is data: CI generates a test per (endpoint × role) and fails when an OpenAPI operation lacks a row (C1.4).
- **Tenant isolation**: API interceptor sets DB session variables inside the request transaction; RLS policies on every tenant table; reviewers and admins use explicit cross-tenant policies limited to assignment/admin scope. Negative cross-tenant suite runs in CI.

## 9. Integration architecture

Hexagonal ports in M14 (TypeScript interfaces) and in the AI service (Python protocols):

| Port | MVP adapter | Phase |
|---|---|---|
| `SmsPort` | Licensed Saudi SMS provider (TBD) + `ConsoleSmsAdapter` for dev | P0 OTP, P1 alerts |
| `EmailPort` | SMTP/REST provider in-Kingdom (TBD) + Mailpit for dev | P0 account, P1 alerts |
| `ObjectStoragePort` | S3-compatible in-Kingdom store; MinIO for dev | P0 |
| `MalwareScanPort` | ClamAV daemon | P0 |
| `OcrPort` | Self-hosted OCR with Arabic support (candidate: Tesseract `ara`+`eng`, or PaddleOCR; benchmark in discovery) | P0 |
| `ModelPort` (LLM, embeddings) | Behind A07 gateway; adapters per Option A/B | P0 |
| `AnalyticsExportPort` | CSV + read-only API | P0 |
| `IdentityVerificationPort`, `EstablishmentRegistryPort`, `QualificationVerificationPort`, `JobExchangePort` | Interface + stub adapter only (no connection) | Design only (X1) |
| Signed webhook `match.generated` | Not enabled in MVP (TR §156) | Later |

An anti-corruption layer is built only when the first external integration is approved (TR §156).

## 10. Core workflows

### 10.1 CV to approved shortlist (RFP Fig. 3)

```mermaid
sequenceDiagram
    autonumber
    actor S as Seeker
    participant W as web
    participant C as core-api
    participant Q as outbox/queue
    participant AI as ai-service
    participant G as model gateway
    actor E as Employer
    actor R as Reviewer
    S->>W: Grant consent (cv_processing, matching)
    W->>C: POST /v1/me/consents
    C->>C: ConsentRecord + audit
    S->>W: Upload CV
    W->>C: POST /v1/me/cv (presigned URL)
    C->>Q: cv.uploaded (consent asserted)
    Q->>AI: POST /jobs/process-cv
    AI->>AI: malware scan → parse/OCR → PII mask
    AI->>G: extract skills (masked text)
    G-->>AI: structured skills (schema-validated)
    AI->>AI: map to taxonomy, embed profile
    AI->>C: callback: skills + embedding stored
    C-->>W: status = ready (≤ 60 s p95)
    S->>W: Confirm/edit skills
    E->>C: Publish vacancy, confirm skills & classification
    C->>Q: vacancy.ready_for_matching
    Q->>AI: POST /jobs/match
    AI->>AI: hard filters (logged) → pgvector recall → composite score → reasons
    AI->>C: callback: MatchRun + results + reasons + versions
    C->>C: apply preserved overrides (BR-04), create Applications status=matched
    C->>R: queue item ready (notification)
    R->>C: approve / remove / reorder / add (reason)
    R->>C: :publish-shortlist
    C->>C: Applications → approved_shared, readiness indicator, audit
    C->>E: shortlist visible (BR-01)
```

### 10.2 Pipeline state machine (RFP §3.4)

```mermaid
stateDiagram-v2
    [*] --> matched: match run
    matched --> approved_shared: reviewer approves & publishes
    approved_shared --> interview_scheduled: candidate confirms slot
    interview_scheduled --> interviewed: employer records
    interviewed --> offer_issued: employer issues offer
    offer_issued --> offer_accepted: candidate accepts
    offer_accepted --> joined: employer confirms joining
    matched --> closed: not_approved (reviewer)
    approved_shared --> closed: withdrawn / not_selected
    interview_scheduled --> closed: withdrawn / not_selected / no_show
    interviewed --> closed: not_selected / withdrawn
    offer_issued --> closed: offer_declined / withdrawn
    offer_accepted --> closed: no_show (did not join)
    joined --> [*]
    closed --> [*]
```

Transition permissions (initial proposal, confirm in A1 — OD-03): reviewer for `matched→approved_shared|closed`; candidate for slot confirmation, offer response, withdrawal; employer for interviewed, offer, not_selected, joined, no_show; admin may close with reason for data-rights cases. **No transition has a "system" actor except consent-withdrawal / deletion handling**, which closes with reason `withdrawn` and is audited.

### 10.3 Consent withdrawal

```mermaid
sequenceDiagram
    actor S as Seeker
    participant C as core-api
    participant Q as queue
    participant AI as ai-service
    S->>C: Withdraw consent (matching)
    C->>C: ConsentRecord(withdrawn) + audit
    C->>Q: consent.withdrawn
    Q->>C: exclude candidate from pool (flag) — immediate
    Q->>AI: purge embedding / cached features
    AI-->>C: purge confirmed
    C->>C: open "matched" applications closed (withdrawn), employer-visible ones per OD
    Note over C: SLA ≤ 24 h, monitored, alert on breach
```

### 10.4 Scoring configuration release

Admin drafts new weights (AD-06) → harness runs on dev set and frozen-test proxy → report attached → admin publishes version → new match runs use it; existing results keep their version. Rollback to previous version is `[PROPOSED]` (OD-12).

## 11. Audit and logging

- **Audit events** (BR-08): `{id, occurred_at, actor_user_id, actor_role, establishment_id?, action, entity_type, entity_id, before?, after?, reason?, model_version?, scoring_config_version?, request_id, prev_hash, hash}`. `hash = SHA-256(prev_hash || canonical_json(event))`. Written by M12 `AuditWriter` in the same transaction as the business change (or through the outbox with exactly-once semantics). Daily verification job recomputes the chain and anchors the daily head hash to a separate write-once object (object-lock bucket). Admins can read and verify, not modify.
- **Application logs**: structured JSON, `request_id`/`trace_id`, no PII (identifiers hashed; CV text never logged). A CI test and a runtime log scrubber enforce it.
- **Analytics events** (UX-06): product events with pseudonymous IDs, no personal data, documented event plan.

## 12. Security and privacy

| Control | Implementation |
|---|---|
| Edge | WAF, rate limits, bot protection, TLS 1.2+ (prefer 1.3), HSTS |
| AppSec | OWASP ASVS L2 checklist mapped to tasks; CSP with nonces; CSRF protection on cookie flows; strict input validation from OpenAPI schemas |
| LLM security | CV/vacancy text treated as data: delimiter-isolated prompts, no tool use, output JSON-schema validation, taxonomy-constrained outputs, injection test corpus (OWASP LLM Top 10) |
| PII masking | A02 masks names, phones, emails, national IDs, addresses, URLs, DOB in Arabic and English (rules + NER); A07 refuses calls whose payload fails the masking verifier; 100 % on independent test set |
| Secrets | KMS-managed; no secrets in repo (secret scanning) |
| Encryption | AES-256 at rest (volume + object store); column encryption for identifiers |
| Supply chain | Lockfiles, Renovate, SBOM (CycloneDX), signed images (cosign), license scan |
| Privacy | Consent per purpose; data minimization in employer views (only what the shortlist needs); retention jobs; DSR saga; DPIA before real data; environment guard prevents real data in dev/staging |

## 13. Deployment architecture

```mermaid
flowchart TB
    subgraph Region["In-Kingdom cloud region (CST-licensed provider, TBD)"]
        subgraph Prod["Production account"]
            lb["Load balancer + WAF"]
            subgraph AZs["Multi-AZ"]
                webP["web ×2+"]
                coreP["core-api ×2+"]
                wrkP["core-workers ×2"]
                aiP["ai-api + ai-workers (GPU pool if Option A)"]
                kcP["Keycloak ×2"]
            end
            pgP[("PostgreSQL multi-AZ + read replica<br/>daily backup + PITR")]
            vkP[("Valkey primary/replica")]
            s3P[("Object storage, encrypted, object-lock for audit anchors")]
            obsP["OTel collector → logs/metrics/traces (in-Kingdom)"]
        end
        subgraph Stg["Staging account (separate keys)"]
            stg["Production-like topology, synthetic/anonymized data"]
        end
        subgraph Dev["Development"]
            dev["Ephemeral/shared; synthetic data only"]
        end
    end
    git["Client-owned Git + CI/CD (in-Kingdom runner)"] --> Dev
    git --> Stg
    git -->|"manual approval, one-step rollback"| Prod
```

- Containers on the provider's managed container service or VMs with a minimal orchestrator; Kubernetes only with measured need (ADR-016).
- IaC: OpenTofu modules in `infra/`; environments are parameter sets. Local dev: Docker Compose (Postgres+pgvector, Valkey, Keycloak, MinIO, Mailpit, ClamAV).
- CI/CD: lint, type-check, unit, integration (Testcontainers), contract tests, permission-matrix tests, cross-tenant tests, AI regression harness, SAST, dependency/container scans, SBOM, image signing; deploy to staging on main; promote to production with approval; rollback = redeploy previous signed image + backward-compatible migrations (expand/contract).

## 14. Scalability and extensibility

- Planning volumes (≤ 50k profiles, ≤ 3k match runs/month, 200 concurrent) fit one PostgreSQL primary with pgvector HNSW; latency target p95 < 5 s for matching over 10k candidates is met by filter-first recall with HNSW + top-K rescoring. ×10 growth: read replica for reporting, more AI workers, partition `pipeline_event` and `audit_event` by month.
- New job families, occupations, skills, localization decisions are reference-data imports (TR-04), not code.
- Future A–E tier 1 (TR §28) gets its own module (`occupied-positions`) after Gate 2 design study; nothing in the MVP schema blocks it (vacancy classification already carries occupation and level).
- Seeker self-application (OD-10), appeal path (OD-11), webhooks, and government adapters plug into existing ports and events.

## 15. Monorepo structure `[RECOMMENDED: ADR-002]`

```
makanna/
├── CLAUDE.md
├── docs/                       # this blueprint (01–14), ADRs, runbooks
├── apps/
│   ├── web/                    # Next.js: app/(public) (auth) (seeker) (employer) (reviewer) (admin)
│   ├── core-api/               # NestJS: src/modules/<m01..m14>/{domain,application,infrastructure,api}
│   └── ai-service/             # Python (uv): makanna_ai/{ingestion,masking,extraction,embeddings,matcher,explanations,gateway,evaluation}
├── packages/
│   ├── contracts/              # OpenAPI specs, generated TS clients, permission matrix, shared zod schemas, error codes
│   ├── ui/                     # design system: tokens, components (RTL-first), Storybook
│   ├── i18n/                   # ar/en message catalogues (ar is the schema source), pluralization helpers
│   └── config/                 # eslint, tsconfig, prettier, dependency-cruiser
├── infra/
│   ├── docker/                 # compose for local dev
│   ├── keycloak/               # realm export, custom SMS OTP authenticator
│   └── tofu/                   # OpenTofu modules + envs (dev, staging, prod)
├── data/
│   ├── synthetic/              # generators and fixtures (no real personal data, ever)
│   └── reference/              # taxonomy import files (versioned)
└── .github|.gitlab/            # CI pipelines (Client-owned)
```
