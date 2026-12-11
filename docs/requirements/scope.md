# MVP scope document · وثيقة نطاق النسخة الأولى

Status: Draft v0.1 for Client approval (T-00-09, MS-1), 10 Dec 2026. RFP phase 1 deliverable; the Client approves it in week 3 (doc 21 MS-1). Until approved, it is the working baseline accepted by the technical partner.

Sources in order of precedence: RFP v2.0 (contractual) → technical reference v3.0 → blueprint docs 01–24. Strategy documents inform the experience but never override the RFP.

## 1. Product in one paragraph

MAKANNA (مكنا) is a private Saudi platform, not a government entity, that matches job seekers to vacancies by skills. Every vacancy is classified, candidates are ranked with stated reasons, a human reviewer approves each shortlist before any establishment sees it, and every decision is recorded. People make the decisions; the system supports them.

## 2. MVP definition

| Item | MVP |
|---|---|
| Delivery | Responsive web application, Arabic RTL first, English second; current mobile browsers; no native apps |
| Users | Four roles: seeker, employer (establishment users), reviewer, admin. Roles are granted, never self-selected |
| Access | Invitation only (no open registration); SMS OTP with email fallback; admin TOTP |
| Hosting | In-Kingdom cloud region of a CST-licensed provider; provider selected after the implementing company is contracted (doc 23 §12) |
| Data | Synthetic during build; real personal data only after DPIA approval |
| Pilot rules | No public vacancy posting, no open seeker registration, no fees until the legal opinion (pilot guidance) |

## 3. In scope (RFP §3.2, Annex A)

| ID | Capability | Priority | Journeys |
|---|---|---|---|
| C1 | Login, four roles, tenant isolation, admin TOTP | P0 | J-SK-1, J-EM-1, J-EM-5, J-AD-1 |
| C2 | Candidate profile, CV upload and parsing (OCR), skill extraction, candidate review of skills | P0 | J-SK-1, J-SK-3 |
| C3 | Establishments and vacancies, lifecycle, skill confirmation, classification card, localization tag | P0 | J-EM-1, J-EM-2 |
| C4 | Explainable matching, reviewer approval, override log, offer-readiness indicator | P0 | J-RV-1…3, J-EM-3 |
| C5 | Eight-status pipeline (statuses provisional, OD-03), interviews, offers, joining confirmation | P0 | J-SK-2, J-EM-3 |
| C6 | Employer and admin dashboards, six indicators, CSV export | P0 | J-EM-4, J-AD-5 |
| C7 | Per-purpose consent, data-subject rights, hash-chained audit log | P0 | J-SK-4, J-AD-3, J-AD-4 |
| C8 | Skills gap and development pathway (Client-approved catalogue) | P1 | J-SK-5, J-AD-6 |
| C9 | SMS and email pipeline notifications | P1 | J-SK-2, J-AD-7 |
| C10 | English interface for seeker and employer journeys (i18n framework is P0) | P1 | all |

Business rules BR-01…BR-08 (doc 02) apply to every capability. The most important: no candidate reaches an employer without reviewer approval (BR-01); no automatic rejection (BR-02); the rank is a deterministic composite score and the language model only extracts and phrases (BR-03); reviewer overrides survive re-matching (BR-04); no processing before consent (BR-05); everything audited (BR-08).

## 4. Out of scope (RFP §3.6; doc 01 §13; doc 11 §7)

Native mobile apps · any government-system integration (ports only) · contracts, e-signature, payments · loyalty, skill tokens · LMS · video interviewing · calendar and ATS integrations · A–E classification engine · open public registration · cross-region DR · seeker job browsing and applying (OD-10, flag off) · candidate comparison · in-app notification centre · appeals (OD-11) · post-joining follow-up (after acceptance).

## 5. Quality and acceptance thresholds (provisional until Gate 1)

| Area | Threshold | Source |
|---|---|---|
| Skill extraction | F1 ≥ 0.75 per language | AI-02 |
| Matching | P@5 ≥ 70 %, NDCG@10 ≥ 0.75 | AI-04 |
| Fairness | Exposure gap ≤ 20 % between agreed groups | AI-17, OD-07 |
| Latency | Matching p95 < 5 s on 10,000 profiles; CV processing ≤ 60 s for 95 % | AI-16, C2 |
| Accessibility | WCAG 2.1 AA in Arabic and English | N11 |
| Security | Independent pen test, no open critical or high | SEC-04 |
| Residency | All personal data in the Kingdom | N7 |

Thresholds measured on synthetic data do not prove real-world quality (see §6).

## 6. Contractual deviations for Gate 1 acceptance

Deferred, **not removed** (doc 21 §11). The Client accepts, defers with a date, or reinstates each at Gate 1.

| ID | RFP deliverable | MVP approach | Implication |
|---|---|---|---|
| CF-12 | Usability testing with real users | AI-assisted reviews and simulated persona walkthroughs (doc 22) | Usability is not proven with real users |
| CF-13 | Expert-graded reference dataset | Synthetic dataset, rubric and AI-assisted grading with partner spot checks (`docs/ai/evaluation-plan.md`) | Gate 2 metrics reflect synthetic data only |
| CF-14 | Human UAT | Automated scenario-based acceptance suite | Acceptance is not confirmed by real users |

## 7. Decisions that shape scope

Open decisions and their gates are in doc 16 and the decision-resolution pack (`docs/decisions/pack.md`). Scope-relevant: OD-03 statuses, OD-05 hosting and cost cap, OD-06 taxonomy, OD-08 retention, OD-10 seeker browsing flag, OD-14 joining confirmation, OD-15 employer roles (provisional baseline accepted), OD-25 and OD-26 (open, no behaviour built). Cloud selection is deferred to contracting.

## 8. Requirements and stories

- Requirements and traceability: doc 02 (every requirement → module, journey, screen, API, data, test).
- User stories with acceptance criteria per journey: [user-stories.md](user-stories.md).
- Screens: doc 11. Journeys: doc 08.

## 9. Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Client (implementation partner) | — | Pending | — |
| Technical partner | Prof. Mamdouh | Pending review | — |
