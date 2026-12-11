# Data-flow and residency map · خريطة تدفق البيانات وموقعها

Status: Draft v0.1 (T-00-03, MS-1), 10 Dec 2026. Requirement N7 and RFP §4.9: every store, processing step and model call holding personal data stays in the Kingdom.

The cloud provider is **not selected**; selection is deferred until the implementing company is contracted (doc 23 §12). Locations below are therefore stated as **requirements** ("KSA region of the selected provider"), not as configured facts. The map is re-validated when the provider is chosen.

## 1. Rule

1. Every runtime component, data store, backup, log sink and model endpoint that receives personal data runs in a Saudi region of a CST-licensed provider.
2. No personal-data path leaves the Kingdom. A dependency that would require one (for example a hosted model or SaaS logging) is not used, or it receives only data with no personal content and is listed in §5.
3. Development and CI use **synthetic data only**; they are not subject to residency because they hold no personal data, and an environment guard blocks real data (SEC-05).

## 2. Context and stores

```mermaid
flowchart TB
    subgraph KSA["Kingdom of Saudi Arabia: KSA region of the selected provider"]
        subgraph Edge
            waf["WAF / CDN / TLS"]
        end
        web["web (Next.js)"]
        idp["Keycloak"]
        api["core-api"]
        wrk["core-workers"]
        ai["ai-api / ai-workers"]
        gw["model gateway (masking verifier)"]
        mdl["Models: Option A self-hosted, or Option B in-Kingdom managed endpoint"]
        pg[("PostgreSQL + pgvector")]
        vk[("Valkey")]
        obj[("Object storage: CVs, exports, audit anchors")]
        bak[("Backups + PITR (in the Kingdom)")]
        obs["Logs, metrics, traces (scrubbed)"]
        sms["Licensed Saudi SMS provider"]
        mail["Email provider with in-Kingdom processing"]
        bi["Client BI (read-only exports)"]
    end
    user(["Users in KSA"]) -->|TLS| waf --> web
    web --> idp
    web --> api
    api --> pg & vk & obj
    wrk --> sms & mail
    wrk --> ai
    idp --> sms & mail
    ai --> obj & pg
    ai --> gw -->|"masked text"| mdl
    pg --> bak
    obj --> bak
    api -.-> obs
    ai -.-> obs
    api --> bi
```

## 3. Personal-data flows

| # | Flow | Data | From → to | Location requirement | Controls | Task |
|---|---|---|---|---|---|---|
| F-1 | Sign-in and OTP | Phone or email, OTP | User → web → Keycloak → SMS/email provider | KSA region; licensed Saudi SMS provider | TLS; OTP limits; no other content in message | T-03-02, T-10-02 |
| F-2 | Consent grant / withdrawal | Consent record, text version | web → core-api → Postgres `core` | KSA | Audit event; versioned texts | T-04-06 |
| F-3 | Profile edit | Identity, contact, preferences | web → core-api → Postgres (column-encrypted identifiers) | KSA; KMS in KSA | RLS; column encryption | T-04-07, T-11-03 |
| F-4 | CV upload | CV file | Browser → presigned URL → object storage (quarantine) | KSA | Short-lived URL; quarantine; ClamAV | T-04-08 |
| F-5 | CV processing | File, text, OCR output | Object storage → ai-workers (ClamAV, OCR, normalization) | KSA; OCR self-hosted | No external OCR; scrubbed logs | T-05-04 |
| F-6 | Masking | Raw text → masked text | ai-workers (A02) | KSA | Rules + NER; verifier | T-05-03 |
| F-7 | Model call (extraction, phrasing) | **Masked** text only | Model gateway → model | KSA: self-hosted (A) or in-Kingdom managed endpoint (B) | Gateway refuses unmasked payloads; endpoint allow-list | T-05-02, T-05-05 |
| F-8 | Embeddings | Masked text → vectors | Gateway → embedding model → Postgres pgvector | KSA | RLS; purge API | T-05-07 |
| F-9 | Matching and reasons | Skills, vectors, scores | ai-workers ↔ Postgres | KSA | Versioned config; audit | T-05-08, T-05-09 |
| F-10 | Review | Shortlist, evidence, decisions | Reviewer web → core-api → Postgres | KSA | Assignment policy; mandatory reasons | T-06-04, T-06-05 |
| F-11 | Sharing with employer | Approved shortlist (minimized fields) | core-api → employer web | KSA | BR-01 RLS view; data minimization | T-06-07 |
| F-12 | Pipeline events | Status per person | Employer/seeker web → core-api → Postgres | KSA | State machine; audit | T-06-08 |
| F-13 | Notifications | Recipient, template text (no CV or match details) | core-workers → SMS / email providers | KSA providers | Consent and preference check | T-10-03 |
| F-14 | Analytics events | Pseudonymous ids, no personal data | web/core → analytics store | KSA (self-hosted or provider region in KSA) | Event plan with PII review | T-00-05 |
| F-15 | Client BI export | Aggregates and pseudonymous records | Reporting schema → BI (read-only) | KSA; Client BI hosting confirmed at handover | Aggregation thresholds | T-10-04 |
| F-16 | Logs, metrics, traces | Scrubbed technical data | All services → observability | KSA | PII scrubber; CI test | T-11-02, T-11-08 |
| F-17 | Backups | Full database and objects | Postgres / object storage → backup | KSA; any disaster-recovery copy also in KSA (cross-region DR is outside MVP scope, doc 01 §13) | Encrypted; retention window | T-11-09 |
| F-18 | Deletion | Delete across stores | M09 saga → Postgres, vectors, objects, Valkey | KSA | Completion record; SLA monitor | T-04-12 |
| F-19 | Audit | Actor, action, before/after | All modules → `audit` schema → daily anchor to object-lock storage | KSA | INSERT-only; hash chain | T-04-01 |

## 4. Stores

| Store | Personal data | Location requirement | Encryption | Retention (OD-08) |
|---|---|---|---|---|
| PostgreSQL `core` | Yes (identity, profile, skills, pipeline, consents) | KSA | At rest + column encryption for identifiers | Configurable per class; values from DPIA |
| PostgreSQL vectors | Yes (derived) | KSA | At rest | Deleted with candidate or on withdrawal |
| PostgreSQL `audit` | Pseudonymous actor ids; before/after may hold personal fields | KSA | At rest | Longest legally required period (OD-08) |
| PostgreSQL `reporting` | Pseudonymous | KSA | At rest | Refreshed views |
| Valkey | Transient (queues, cache) | KSA | At rest where offered; TLS | Minutes to hours; purged in deletion saga |
| Object storage | CV files, exports | KSA | Server-side encryption | Configurable; deleted in saga |
| Backups | Copies of the above | KSA | Encrypted | Backup window, stated in privacy notice |
| Logs / traces | None by design (scrubbed) | KSA | At rest | Operational period |

## 5. Non-personal external paths

| Path | Data | Why allowed |
|---|---|---|
| Package registries (npm, PyPI), container registries during build | Code and dependencies only | No personal data; build time only |
| GitHub repository and Actions (current development) | Code and synthetic fixtures only | No personal data; synthetic-fixture scan and secret scan in CI. Production CI/CD moves to Client-owned in-Kingdom runners (doc 04 §13) |
| Font files (self-hosted IBM Plex Sans Arabic) | None | Served from the platform, no third-party font CDN |

No other external path exists. **No out-of-Kingdom path carries personal data.**

## 6. Checks

- [ ] Provider selected and its KSA region named for every row of §3 and §4 (deferred to contracting, doc 23 §12).
- [ ] Model gateway allow-list contains only in-Kingdom endpoints (T-05-02).
- [ ] Observability and analytics sinks confirmed in KSA (T-11-08).
- [ ] SMS and email providers confirmed licensed and processing in KSA (T-10-02).
- [x] Development and CI hold synthetic data only (fixture scan in CI).
- [x] Fonts self-hosted.

## 7. Regulatory note

The current PDPL framework permits transfers outside the Kingdom only under defined conditions; SDAIA's October 2026 draft amendments to the Implementing Regulations would add an explicit in-Kingdom storage requirement for controllers (draft, not in force at the time of writing). MAKANNA's design already keeps every personal-data path in the Kingdom, so neither text changes the architecture. The legal opinion (non-blocking) confirms the position.
