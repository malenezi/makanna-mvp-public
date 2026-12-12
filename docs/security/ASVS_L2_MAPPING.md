# OWASP ASVS 4.0.3 Level 2 mapping · مطابقة متطلبات ASVS

Status: v0.1 (T-11-01, MS-2 increment 1), 11 Dec 2026. Requirement N8 (doc 02). Each row maps an ASVS chapter area to the control in this repository, the test that proves it, or the task that owns it. Review at each increment, before the pen test (T-11-11) and at Gate 2.

**Status**: *Tested* = implemented and covered by an automated test now; *Partial* = part implemented, rest owned by the linked task; *Planned* = owned by the linked task; *Contract* = hosting or provider control for the implementing company (doc 23 §12); *N/A* = not applicable to this design.

| ASVS area | Control in MAKANNA | Status | Evidence or owner |
|---|---|---|---|
| V1 Architecture, threat model | Modular monolith with module boundaries enforced; STRIDE + LLM Top 10 threat model | Partial | `docs/security/threat-model.md`; `deps:check` in CI; review before T-11-11 |
| V2.1–2.2 Authentication, no passwords | Passwordless sign-in: 6-digit code ≤ 5 min, 5 attempts then 15 min lock, resend ≥ 60 s, no account enumeration, no self-registration | Tested | `OtpRulesTest`, `infra/keycloak/e2e/otp-flow.test.mjs` |
| V2.8 Multi-factor for privileged users | Administrators need TOTP; enrolment required before the first token | Tested | `otp-flow.test.mjs` (admin, new admin); journey `increment1.spec.ts` |
| V2.10 Service authentication | Core API uses the `makanna-core` client-credentials account; secret supplied at run time, never in the repository | Tested | `test/keycloak-directory.test.ts`; CI job fetches the secret per run |
| V3.2–3.4 Session tokens and cookies | Encrypted HttpOnly cookie (A256GCM), `SameSite=Lax`, `Secure` on HTTPS, no tokens in browser scripts | Tested | `apps/web/src/auth/session.test.ts`; journeys |
| V3.3 Session timeouts and logout | Idle 30 min (15 min administrators) enforced on the server; sign-out ends the Keycloak session; refresh-token rotation | Tested | `idle.spec.ts`; `increment1.spec.ts` (sign-out); realm policy check in `otp-flow.test.mjs` |
| V3.5 Token-based sessions | Access tokens verified for issuer, audience `makanna-api`, algorithm, expiry, subject and establishment claim | Tested | `test/auth-guard.e2e.test.ts` |
| V4.1 Access control, deny by default | Global guard; every operation declares a permission; undeclared routes are refused | Tested | `permission-matrix.generated.test.ts` |
| V4.2 Object-level access, tenant isolation | Row-level security on every tenant table; other tenants' records answer 404 | Tested | `tenancy.int.test.ts` coverage check; `invitations.int.test.ts` |
| V4.3 Administrative interfaces | Administration host with 15 min idle and TOTP | Partial | Realm and idle tested; host and screens T-09-01 |
| V5.1 Input validation | Explicit validation in services; JSON body limit 100 KB; malformed ids answer 404 | Partial | `security-baseline.e2e.test.ts`; schema validation per operation grows with each API (contract-first) |
| V5.2–5.3 Output encoding, injection | React escaping; parameterized SQL only (postgres.js tagged templates; the migration runner alone executes reviewed SQL files) | Partial | Code review; an automated check for string-built SQL is a follow-up |
| V5.5 Deserialization, LLM output | Schema-constrained model outputs; injection corpus | Planned | T-05-05, T-11-04 |
| V6 Cryptography at rest | Column encryption for identifiers with KMS envelope | Planned | T-04-07 (local stub), T-11-03 (blocked on KMS/provider) |
| V7 Logging | Structured JSON logs without PII; authorization header redacted; audit chain for state changes | Tested | T-11-02 log scrubber test; `audit.int.test.ts` |
| V7.3 Log protection | Append-only, hash-chained audit with anchoring and verification | Tested | `audit.int.test.ts`; CI `audit:verify` |
| V8 Data protection | `Cache-Control: no-store` on all API responses; contacts stored only as hash and masked hint; synthetic data only | Tested | `security-baseline.e2e.test.ts`; `invitations.int.test.ts` |
| V9 Communications | TLS 1.2+ at the edge, HSTS sent by the web app | Partial | HSTS header tested (`e2e/security-headers.spec.ts`); TLS termination is Contract (hosting) |
| V10 Malicious code, dependencies | Dependency review, SBOM, licence check, secret scan, CodeQL | Tested | CI jobs `security`, `codeql` |
| V11 Business logic, anti-automation | Rate limits on every API route, tight limits on public invitation token routes; single-use invitations bound to the invited contact; idempotent commands | Tested | `security-baseline.e2e.test.ts`; `invitations.int.test.ts`; `idempotency.int.test.ts` |
| V12 Files and resources | Quarantined presigned upload, malware scan, type and size checks | Planned | T-04-08, T-05-01 |
| V13 API | RFC 9457 errors with stable codes; OpenAPI contract matches code | Tested | `permission-matrix.generated.test.ts`; contracts lint |
| V14.4 HTTP security headers | API: `nosniff`, `default-src 'none'`, no framing, no referrer. Web: CSP (same-origin, no framing, no objects, form-action self), `nosniff`, `Referrer-Policy: same-origin`, COOP, Permissions-Policy, HSTS | Partial | `security-baseline.e2e.test.ts`; `e2e/security-headers.spec.ts`. Open item: web scripts still need `'unsafe-inline'` because pages are prerendered; move to a nonce-based policy when pages become dynamic (owner T-11-01 follow-up before T-11-11) |
| V14.2 Dependencies, build | Locked installs, pinned base images, signed images and one-step rollback | Partial | `--frozen-lockfile` in CI; signing and rollback T-11-07 |

## Open items from this baseline

1. Web CSP `'unsafe-inline'` for scripts (V14.4), described above.
2. Rate-limit counters are kept in memory per instance. Before more than one core API instance runs, move them to Valkey (staging runbook, T-11-07).
3. `TRUST_PROXY_HOPS` must match the hosting proxy chain so limits apply per client, not per proxy (Contract, staging runbook).
