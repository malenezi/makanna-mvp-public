# Increment 1 report: identity, tenancy, audit

Date: 11 Dec 2026. Plan and conditions: [execution-plan.md](execution-plan.md). Traceability and test detail: [README.md](README.md). Status of the 13 criteria: doc 14 §10. Synthetic data only. Authorization to build is not Client scope approval or Gate 1 sign-off; MS-1 stays open.

## 1. Capabilities delivered

| Capability | Tasks |
|---|---|
| Tamper-evident audit: database-computed hash chain, append-only for every role including the owner, verification and anchoring, audited verification endpoint | T-04-01 |
| Authorization in the backend: deny-by-default guard, every operation declares a permission, matrix in the contract | T-03-06, T-03-08 |
| Tenant isolation: row-level security on every tenant table, other tenants' records answer 404, coverage check over every table | T-03-07, T-03-09 |
| Sign-in without passwords: Keycloak realm as code, MAKANNA OTP extension (phone or email, 6 digits, 5 min, 5 attempts then 15 min lock, resend after 60 s, no account enumeration), administrator TOTP with enrolment, Arabic-first theme | T-03-01…T-03-04 |
| Web sign-in: code + PKCE, encrypted server-side session, idle timeout 30 min (15 min administrators) enforced on the server with a warning in the page, role-based routing, sign-out that ends the Keycloak session | T-03-05 |
| Invitation-only joining: single-use invitations, contacts stored only as hash and masked hint, account prepared in Keycloak without a role, role and establishment granted on acceptance, only the invited person can accept | T-03-10, T-03-05 |
| Reliable commands: transactional outbox with relay, `Idempotency-Key` on invitation commands | T-04-02 |
| Security baseline: API and browser headers, rate limits on every route (tight on public token routes), body-size limit, ASVS L2 mapping | T-11-01 |
| Replaceable integrations: M14 ports for SMS, email, storage, analytics export and four future systems; development adapters limited to synthetic contacts; stubs that never reach outside | T-10-01 |

## 2. Demonstrable journeys (real Keycloak, core API under the application role, web app)

1. **Seeker joins by invitation (Arabic).** Invitation sent by SMS → SH-05 shows role and validity → sign-in with the SMS code → «قبول الدعوة» → seeker home with confirmation. The role is recorded in the platform and Keycloak and in the audit chain. The employer experience answers 403. Sign-out ends the Keycloak session.
2. **HR officer joins an establishment (English).** Invitation by email. A different signed-in person who opens the forwarded link gets «not found»; the refusal is audited and no role is granted. The invited person signs in with the email code, accepts and lands in the employer experience for that establishment.
3. **Administrator** signs in with code and TOTP and is not routed into user experiences (the administration host is T-09-01).
4. **Idle timeout**: the page warns, then moves to «انتهت جلستك»; the server refuses an idle session even with scripts turned off.

Recording: each journey is recorded as a video in CI (artifact `increment-1-journeys` on the CI run, kept 14 days). Screens: `screens/sh05-invitation-ar.png`, `screens/seeker-home-ar.png`, `screens/employer-home-en.png`, `screens/signin-*`.

## 3. Acceptance criteria

| Criterion | State after increment 1 |
|---|---|
| A-1 permission matrix | Met in tests for every current operation |
| A-2 tenant isolation | Met in tests for every current tenant table, through the API and in SQL |
| A-3 OTP and administrator MFA | Met: time-travel rule tests, real Keycloak suite, browser journeys |
| A-4 audit tamper detection | Met in tests |
| A-13 recorded ar/en demo | Increment 1 part recorded; vacancy file, seeker onboarding and ranked list come with increments 2 and 3 |
| A-5 to A-12 | Outstanding; owned by increments 2 and 3 |

## 4. Test and security evidence

| Suite | Result |
|---|---|
| Core API unit and API tests | 90 pass |
| Core API integration (PostgreSQL 16 + pgvector, Valkey) | 51 pass |
| Keycloak OTP rule tests (Java) | 14 pass |
| Keycloak end-to-end on a real Keycloak 26 | 11 pass |
| Browser journeys on the full stack (ar/en, axe) | 5 pass, plus 2 idle-timeout journeys |
| Web unit tests | 14 pass |
| Web prototype journeys and security headers (ar/en, axe) | pass |
| CI | Every job green on each merged change, including the new full-stack job |

Security notes: authorization is enforced by the API guard and by row-level security, never by the interface alone; the core API runs as an application role in the journeys, so row-level security applies. A defect found by the journeys and fixed: cleared session cookie chunks reached server pages as empty cookies and voided the session there.

## 5. Open risks and decisions for you

1. **Invitation bound to the invited contact** (security control added in this increment). The person must sign in with the phone or email the invitation was sent to; anyone else gets «not found». Recommended to keep.
2. **Invitation validity 72 hours** is a configurable default (`INVITATION_TTL_HOURS`); the sources give no value.
3. **OD-21** (who invites seekers): both sources are built and switched by configuration, provisional value both; invitations go to synthetic contacts only until decided.
4. **Inviting and activating need an administrator**, whose screens are MS-6 (T-09-01…T-09-03). In the demos the administrator acts through the API. Increment 2 needs an activated establishment for the vacancy file; I plan establishment registration and activation through the API with the existing admin role, keeping the admin screens in MS-6. Say if you prefer a minimal activation screen in increment 2 instead.
5. **SMS and email providers** are not chosen (T-10-02 blocked); development adapters only, and production refuses to start without real providers.
6. **Browser CSP** still allows inline scripts because pages are prerendered; nonce-based policy is a tracked follow-up (ASVS V14.4).
7. **Rate-limit counters** are per instance; a shared store is needed before scaling out (staging runbook).

## 6. Repository and milestone status

- All 14 increment-1 tasks are **In Review** (T-03-01…T-03-10, T-04-01, T-04-02, T-10-01, T-11-01); a human marks them Completed.
- Merged to `develop` through pull requests with green CI: 23–31 (32 when CI is green). `main` is unchanged; a `develop` → `main` pull request waits for your review when you want one.
- MS-1 remains open (Client scope approval, Gate 1). MS-2/MS-3 continue with increment 2 (employer vacancy file and seeker onboarding journeys) unless you say otherwise.
