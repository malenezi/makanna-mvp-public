# Threat model · نموذج التهديدات

Status: Draft v0.1 (T-00-02, MS-1), 10 Dec 2026. Method: STRIDE per container and trust boundary of doc 04 §3, plus the OWASP Top 10 for LLM Applications (2025). Peer review: technical partner (SEC-03). Review again at Gate 2, before the pen test (T-11-11), and whenever a container, provider or trust boundary changes.

Scope: the MVP as designed in doc 04. The cloud provider is **not selected** (doc 23 §12, deferred until the implementing company is contracted), so provider controls are stated as requirements, not as configured facts. Data is synthetic until a DPIA approves real data (SEC-05).

Legend. **Status**: *In place* = implemented and tested in the repository now; *Planned* = owned by the linked task; *Contract* = responsibility of the implementing company per doc 23 §12 / doc 21 §12. **L/I** = likelihood / impact (H, M, L) before mitigation.

## 1. Assets

| ID | Asset | Class (doc 04 §7.4) | Why it matters |
|---|---|---|---|
| AS-1 | Seeker identity and contact (name, phone, email, national ID if collected) | Restricted | Direct identifiers; PDPL |
| AS-2 | CV files, extracted text, skills with spans | Restricted | Rich personal data; injection carrier |
| AS-3 | Embeddings (candidate, vacancy) | Restricted (candidate) | Derived personal data; must be purged on withdrawal (C7.2) |
| AS-4 | Consent records and data-subject requests | Restricted | Legal basis evidence |
| AS-5 | Approved shortlists, pipeline per person, review decisions and reasons | Restricted | BR-01: employer sees only approved candidates |
| AS-6 | Vacancies and establishment data | Confidential | Tenant commercial data |
| AS-7 | Scoring configuration, model and prompt versions | Internal | Integrity of matching; fairness |
| AS-8 | Audit chain (BR-08) | Internal, integrity-critical | Evidence; nobody may alter |
| AS-9 | Credentials: OTP secrets, TOTP seeds, tokens, KMS keys, CI secrets | Secret | Account takeover, data exposure |
| AS-10 | Reference data (taxonomy, localization decisions) | Reference | Integrity of classification |

## 2. Trust boundaries

```mermaid
flowchart LR
    U(["Users: seeker · employer · reviewer · admin"])
    subgraph TB1["TB-1 Internet → edge"]
        E["WAF / CDN / TLS"]
    end
    subgraph TB2["TB-2 Presentation"]
        W["web (Next.js)"]
        A["admin host"]
    end
    I["Keycloak (IdP)"]
    subgraph TB3["TB-3 Core"]
        C["core-api"]
        CW["core-workers"]
    end
    subgraph TB4["TB-4 AI"]
        AI["ai-api / ai-workers"]
        G["model gateway"]
    end
    subgraph TB5["TB-5 Data"]
        P[("PostgreSQL + pgvector")]
        V[("Valkey")]
        O[("Object storage")]
    end
    M["Models (Option A self-hosted / B in-Kingdom managed)"]
    X["SMS · email providers"]
    CI["TB-7 CI/CD and repository"]
    U --> E --> W & A
    W --> I
    W --> C
    A --> C
    C --> P & V & O
    CW --> X
    CW --> AI
    AI --> G -->|"TB-6 egress: masked text only"| M
    AI --> P & O
    CI -.->|"signed images"| W & C & AI
```

| ID | Boundary | Crossing data | Primary controls |
|---|---|---|---|
| TB-1 | Internet → edge | All user traffic | TLS 1.2+ (prefer 1.3), HSTS, WAF, rate limits, bot protection |
| TB-2 | Edge → web / admin host | Pages, form posts, tokens | OIDC code + PKCE, CSP with nonces, security headers, separate admin host |
| TB-3 | web → core-api | Access token, REST JSON | JWT validation, `@Permission` guard, OpenAPI validation, tenant context |
| TB-4 | core → AI service | Job ids, signed callbacks | Internal network only, signed callbacks, idempotency, consent precondition |
| TB-5 | Services → data stores | SQL, objects, cache keys | Least-privilege DB roles, RLS, encryption at rest, column encryption |
| TB-6 | Model gateway → models | Masked text, embeddings | Masking verifier blocks unmasked payloads, in-Kingdom endpoint only, cost caps |
| TB-7 | Repository / CI → environments | Code, images, secrets | Reviewed PRs, CI checks, secret scanning, SBOM, signed images, approval to prod |
| TB-8 | core-workers / IdP → SMS and email providers | Phone, email, OTP, notification text | Licensed in-Kingdom providers, minimal content, no personal data beyond the recipient |

## 3. STRIDE per container

### 3.1 Edge and web (TB-1, TB-2)

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| W-1 | S | Session hijack through stolen cookie or token | M/H | HttpOnly, Secure, SameSite cookies; short access tokens; refresh rotation with reuse detection; idle timeout 30 min (admin 15) | T-03-01, T-03-05 | Planned |
| W-2 | T | XSS through user-supplied text (CV, vacancy, reasons) | M/H | React escaping; no `dangerouslySetInnerHTML`; CSP with nonces; bidi isolation does not use HTML injection | T-11-01 | Partial: security headers in place (`apps/web/next.config.ts`); CSP planned |
| W-3 | T | Clickjacking of approval or consent screens | L/M | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'` | T-11-01 | In place (XFO); CSP planned |
| W-4 | I | Direction or language switch leaks state in URL | L/L | Locale switch keeps only the path; no personal data in URLs or query strings | T-02-09 | In place |
| W-5 | I | Record existence disclosed by "denied" vs "not found" | M/M | Unauthorized record access returns the not-found state (SH-07) | T-02-09, T-03-06 | In place (UI); API planned |
| W-6 | D | Volumetric or OTP-request flooding | M/M | WAF rate limits; per-number and per-IP OTP limits; CAPTCHA only as escalation | T-03-02, T-11-01 | Planned / Contract (WAF) |
| W-7 | E | Admin functions reachable from the public host | L/H | Separate admin host, TOTP gate, 15-min idle, network allow-list option | T-09-01, T-03-03 | Planned |
| W-8 | R | User denies having consented | L/M | Consent records carry text version and timestamp; audit event per grant and withdrawal | T-04-06, T-04-01 | Planned |

### 3.2 Identity provider (Keycloak)

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| I-1 | S | OTP brute force | M/H | 6 digits, ≤ 5 min, 5 attempts → 15-min lockout, resend ≥ 60 s | T-03-02 | Planned |
| I-2 | I | Account enumeration on sign-in | M/M | Neutral message «إن كان الرقم مسجلًا فسيصلك رمز» (SH-02) | T-03-02, T-07-01 | Planned |
| I-3 | S | SIM swap or SMS interception for admins | L/H | Admin TOTP mandatory; reviewer TOTP recommended (OD) | T-03-03 | Planned |
| I-4 | E | Self-selected roles | L/H | Roles only via admin grant or invitation type; every role change audited (SEC-06) | T-03-10, T-09-03 | Planned |
| I-5 | T | Realm misconfiguration drift | M/M | Realm as code, imported on start, reviewed in PRs | T-03-01 | Planned |

### 3.3 Core API and workers

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| C-1 | E | Broken object-level authorization across tenants | M/H | RLS on every tenant table; `SET LOCAL` tenant context per transaction; cross-tenant negative suite in CI | T-03-07, T-03-09 | Planned |
| C-2 | E | Endpoint without a permission rule | M/H | Permission matrix as data; CI generates a test per operation × role and fails on a missing row | T-03-06, T-03-08 | Planned |
| C-3 | I | Employer sees candidates before reviewer approval (BR-01) | M/H | Employer read models and RLS view expose only `approved_shared` and later statuses | T-06-07 | Planned |
| C-4 | T | Pipeline status skipped or forged | M/M | State machine as data; transitions API validates actor, from-state and reason code | T-06-08 | Planned |
| C-5 | R | Reviewer denies a decision | L/M | Mandatory reason; audit event in the same transaction | T-06-05, T-04-01 | Planned |
| C-6 | I | Personal data in logs | M/H | pino redaction plus PII scrubber on every line; CI test | T-11-02 | In place (`apps/core-api/src/common/pii-scrubber.ts`, tests) |
| C-7 | D | Duplicate jobs or callbacks | M/L | Idempotency-Key middleware; transactional outbox | T-04-02 | Planned |
| C-8 | T | Mass assignment or invalid input | M/M | Validation from OpenAPI schemas; RFC 9457 errors without internals | T-01-06, T-11-01 | Partial: RFC 9457 filter in place |
| C-9 | T | Scoring configuration changed without evaluation | L/H | Versioned configs; harness re-run gate before release; audit | T-05-11, T-09-06 | Planned |

### 3.4 AI service and model gateway

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| A-1 | T | Prompt injection in CV or vacancy text | H/M | See §4 LLM01 | T-05-05, T-11-04 | Planned |
| A-2 | I | Unmasked personal data sent to a model | M/H | A02 masking (rules + NER, ar/en); gateway refuses payloads failing the verifier; 100 % on independent set | T-05-03, T-05-02 | Planned |
| A-3 | I | Model endpoint outside the Kingdom | L/H | Gateway allow-list of in-Kingdom endpoints; residency map review; config check in CI | T-05-02, T-00-03 | Planned |
| A-4 | S | Forged job callback to core | L/H | Signed callbacks; internal network only | T-05-01 | Planned |
| A-5 | D | Cost or latency exhaustion | M/M | Per-match and monthly caps (80 % alert, 100 % stop with fallback), timeouts, queue limits | T-05-02 | Planned |
| A-6 | I | Personal data in AI logs | M/H | Python logging scrubber; CI test | T-11-02 | In place (`apps/ai-service/makanna_ai/logging_scrub.py`, tests) |
| A-7 | T | Malicious file (macro, polyglot, zip bomb) | M/H | Quarantine bucket; ClamAV; size and page limits; parsing in isolated worker | T-04-08, T-05-04 | Planned |

### 3.5 Data stores

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| D-1 | T | Audit events altered or deleted | L/H | INSERT-only grants; UPDATE/DELETE/TRUNCATE revoked; hash chain; daily verification and anchor to object-lock storage | T-01-07, T-04-01 | Partial: grants in place (`0000_foundation.sql`); chain planned |
| D-2 | I | Database dump exposes identifiers | L/H | Encryption at rest; column encryption with KMS envelope for direct identifiers | T-04-07, T-11-03 | Planned / Contract (KMS) |
| D-3 | E | Application role owns schema | L/H | Separate owner; `app_rw`, `app_audit_writer`, `app_reporting` least privilege | T-01-07 | In place |
| D-4 | I | Embeddings or cache keep data after withdrawal | M/H | Deletion saga across rows, embeddings, objects and Valkey keys; SLA monitor ≤ 24 h | T-04-12, T-06-12 | Planned |
| D-5 | I | Long-lived object URLs shared | M/M | Presigned URLs, short expiry, no public buckets | T-04-08 | Planned |
| D-6 | D | Data loss | L/H | Daily backup, PITR, restore drill | T-11-09 | Planned / Contract |

### 3.6 External providers (TB-8) and supply chain (TB-7)

| ID | STRIDE | Threat | L/I | Mitigation | Task | Status |
|---|---|---|---|---|---|---|
| X-1 | I | SMS or email content leaks personal data | M/M | Templates contain no CV or match data; links require sign-in | T-10-03 | Planned |
| X-2 | S | Sender spoofing | M/M | Registered sender ID; SPF, DKIM, DMARC | T-10-02 | Contract |
| X-3 | T | Malicious dependency | M/H | Lockfiles, Dependabot, dependency review, SBOM (CycloneDX), licence policy | T-01-08 | In place |
| X-4 | I | Secret committed | M/H | gitleaks in CI, pre-commit secret scan | T-01-08 | In place |
| X-5 | T | Unreviewed change reaches main | M/H | PRs with green CI; `main` only via reviewed develop→main PR; branch protection pending GitHub plan (D-11) | T-01-01 | Partial (process rule; protection pending) |
| X-6 | T | Tampered image deployed | L/H | Signed images (cosign), verified at deploy | T-11-07 | Planned |
| X-7 | T | Static analysis gaps | M/M | CodeQL on JS/TS and Python, fails on error-level findings | T-01-08 | In place (SARIF artefacts) |

## 4. OWASP Top 10 for LLM Applications (2025)

| ID | Risk | How it applies | Mitigation | Task | Status |
|---|---|---|---|---|---|
| LLM01 | Prompt injection | CVs and vacancies are untrusted text that reaches prompts | Delimiter-isolated prompts; text treated as data; no tools or actions; schema-constrained output; taxonomy-constrained values; injection corpus in CI | T-05-05, T-11-04 | Planned |
| LLM02 | Sensitive information disclosure | Model could echo identifiers or other candidates' data | Masking before egress; one candidate per call; output scanned for identifiers; no training on user data | T-05-03, T-05-02 | Planned |
| LLM03 | Supply chain | Model weights, tokenizers, hosted endpoints | Model registry with licence and hash; allow-listed sources; benchmark plan records licences | T-05-11, T-00-06 | Planned |
| LLM04 | Data and model poisoning | Reference data or evaluation set tampered | Versioned reference data with audit; frozen evaluation set with hash; synthetic data generator is deterministic | T-04-03, T-00-04, T-01-09 | Planned |
| LLM05 | Improper output handling | Output rendered or stored without validation | JSON-schema validation; values mapped to taxonomy ids; explanations only from reason codes plus grounded spans; rendered as text | T-05-05, T-05-09 | Planned |
| LLM06 | Excessive agency | Model acts on the platform | No tool use; AI only proposes; reviewer approves before any employer sees a candidate (BR-01) | T-06-05, T-06-07 | Planned (by design) |
| LLM07 | System prompt leakage | Prompts reveal scoring logic | Prompts hold no secrets or weights; scoring is deterministic code outside the model | T-05-08 | Planned (by design) |
| LLM08 | Vector and embedding weaknesses | Embedding inversion; cross-tenant retrieval | Embeddings stay in Postgres under RLS; never exposed by API; purge on withdrawal | T-05-07, T-06-12 | Planned |
| LLM09 | Misinformation | Wrong skill extraction or reason | Confidence and spans shown to reviewers; reviewer can correct; disclaimer on AI output; evaluation thresholds per family | T-05-09, T-05-10, T-02-07 | Partial: disclaimer and evidence components in place |
| LLM10 | Unbounded consumption | Cost or latency blow-up | Token limits, timeouts, per-match and monthly caps, queue back-pressure | T-05-02 | Planned |

## 5. Domain abuse cases

| ID | Abuse | Mitigation | Task |
|---|---|---|---|
| AB-1 | Reviewer favours or hides a candidate | Mandatory reasons; override store; decision history; monitoring of override rate | T-06-05, T-05-13 |
| AB-2 | Employer scrapes candidate data | Data minimization in employer views; rate limits; audit of views on shortlist | T-06-07, T-11-01 |
| AB-3 | Invitation link reuse | Single use, expiry, bound to role and establishment | T-03-10 |
| AB-4 | Bias in matching | Exposure-gap metric per group (OD-07), evaluation per family and language | T-05-10 |
| AB-5 | Regulatory exposure (pilot guidance) | No public vacancy posting, no open registration, no fees until legal opinion | Product rule, doc 01 |

## 6. Residual risks and open items

- Provider controls (WAF, KMS, backups, network isolation) are requirements until the implementing company is contracted and the provider is selected (doc 23 §12). Re-run this model against the chosen provider's architecture.
- Branch protection is pending a GitHub plan (D-11); the process rule in CLAUDE.md applies meanwhile.
- Reviewer TOTP is a recommendation pending an open decision.
- Breach notification duties depend on the PDPL Implementing Regulations; SDAIA published draft amendments in October 2026 (see `docs/privacy/breach-response.md`).

## 7. Review log

| Date | Change | By |
|---|---|---|
| 10 Dec 2026 | v0.1 drafted for Gate 1 | Claude (technical partner review pending) |
