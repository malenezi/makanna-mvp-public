# 01 · Product Context — MAKANNA (مَكَنّا)

| Item | Value |
|---|---|
| Document status | Draft blueprint v0.1, 10 Dec 2026. Nothing in this document is approved by the Client. |
| Sources | **[RFP]** `MAKANNA_MVP_RFP/MAKANNA_MVP_RFP_EN_v2.docx` (MKN-RFP-2026-01 v2.0, supersedes v1.0). **[TR]** `01_التصميم_التقني_والمنتج.md` v3.0 (8 Dec 2026), cited as TR §N. **[LOGO]** supplied `Logo.png`. **[AUI]** `arabic-ui` skill (JKc66/arabic-ui). |
| Precedence | RFP = contractual MVP scope → TR = detailed logic → LOGO = brand → AUI = Arabic UX standard. Conflicts are logged in §12, never silently resolved. |

**Labels used in every blueprint document**

| Label | Meaning |
|---|---|
| `[CONFIRMED]` | Stated in the RFP, or in the TR and not contradicted by the RFP. |
| `[RECOMMENDED]` | Architectural recommendation from this blueprint. Needs Gate 1 approval. |
| `[PROPOSED]` | Improvement beyond the RFP. Needs a change request (RFP §12.3) to enter scope. |
| `[OPEN]` | Decision that needs the Client's approval. Tracked as `OD-xx` (§11). |

---

## 1. Vision and positioning

**One sentence.** MAKANNA is a private, Arabic-first, skills-based recruitment platform in which every shortlist is explained, approved by a human specialist, and traced from the vacancy to a confirmed joining. `[CONFIRMED: RFP §1.2]`

**The chain MAKANNA documents** `[CONFIRMED: TR §21]`:

> need → classification → explained match → specialist approval → establishment decision → confirmed joining → follow-up → measurement
> (احتياج ← تصنيف ← مطابقة مفسَّرة ← اعتماد مختص ← قرار المنشأة ← مباشرة مؤكدة ← متابعة ← قياس)

**Positioning in the localization landscape.** The master prompt describes MAKANNA as a *workforce-localization capability layer* focused on sustainable employment, not hiring numbers. The sources support this framing with three precise limits:

1. MAKANNA is **a private initiative** owned by the implementation partner through a platform company. It must not state or imply government endorsement, sponsorship or partnership, in the product or its copy. `[CONFIRMED: RFP §1.3 positioning rule; TR §79]`
2. It **complements** institutional processes by producing evidence (classified vacancies, explained matches, approved decisions, confirmed joinings). It does **not** integrate with any government system in the MVP; it only exposes adapter ports for later. `[CONFIRMED: RFP §3.6, §4.6]`
3. Approved wording: "a private Saudi platform with national reach" (منصة سعودية خاصة ذات نطاق وطني). Banned wording: "national platform", "AI agents / multi-agent", "recruitment automation", "replacement (إحلال)", "skill tokens", "pilot sector". `[CONFIRMED: TR §79]`

**What MAKANNA is not:** a public job board, a generic ATS, an HR suite, a learning management system, a contracts/e-signature tool, or an automated decision-maker.

## 2. Problem statement

Establishments that want to localize roles sustainably lack three things at once:

| Gap | Effect today | MAKANNA response |
|---|---|---|
| Comparable, structured vacancies | Job ads are free text; sector is inferred from the employer, not the role | Vacancy classification card: occupation, skills, level, establishment context, derived localization tag (TR §27) |
| Trustworthy Arabic skill understanding | Keyword search fails on Arabic and mixed CVs | Arabic/English extraction linked to an approved taxonomy, with evidence span and confidence (RFP §5.1) |
| Explainable, accountable shortlists | Screening is opaque; nobody can reconstruct why a candidate was or was not put forward | Composite score + ≥ 3 evidence-based reasons + mandatory human approval + append-only audit (RFP C4, C7, BR-01–08) |
| Outcome evidence | Hiring is counted at "offer", not at confirmed joining | Eight-status pipeline ending in *Joined (confirmed)*, six indicators computed from events (RFP C5, C6) |

## 3. Users and stakeholders

### 3.1 Product roles (four, contractual) `[CONFIRMED: RFP §3.1]`

| Role | Arabic | Scope |
|---|---|---|
| Job seeker | الباحث عن عمل | Own profile, CV, skills, consents, data-rights requests; own match status and pipeline; respond to interviews and offers |
| Employer | المنشأة (ممثل المنشأة) | User of an activated establishment (tenant); several users per establishment; sees only own vacancies, confirmed skills, **approved** shortlists and pipeline |
| Reviewer | المختص (المراجِع) | Client-side recruitment specialist; reviews ranked lists for **assigned** vacancies; approves, removes, reorders or adds candidates with a mandatory reason |
| Platform administrator | المشرف | Client operations; activates establishments, manages users, taxonomy, scoring configuration, templates; MFA mandatory; every action audited |

TR §23 adds an *HR officer* role inside the establishment and a later *training partner*; neither is a separate MVP role. See CF-04.

### 3.2 Stakeholders (non-users)

The implementation partner (Client, product owner, gate decisions); the technical partner (author of TR); domain experts who label the reference dataset; an independent label reviewer; an independent penetration-test firm; the DPIA owner (Client); participating establishments in the pilot ("participating group", never "pilot sector"). `[CONFIRMED: RFP §5.3, §9.4; TR §87]`

## 4. Core value proposition

| For | Value |
|---|---|
| Establishment | Shortlists it can trust and defend: each candidate arrives with reasons, evidence, and a named approver; vacancy classification makes roles comparable |
| Job seeker | Skills recognized from an Arabic CV, editable by the seeker; transparent status; no silent automated rejection; control over consent and data |
| Reviewer | A ranked, explained queue that shortens screening, with overrides that the algorithm cannot silently undo |
| Client / programme | Reproducible evidence of localization outcomes at *confirmed joining*, broken down by job family and localization tag |

## 5. Product objectives and success measures `[CONFIRMED: RFP §1.3, §5.4]`

| ID | Objective | Acceptance measure |
|---|---|---|
| OBJ-1 | Accurate Arabic-first skill understanding | Extraction F1 ≥ 0.75 per language on the frozen dataset |
| OBJ-2 | Relevant, explainable shortlists | Precision@5 ≥ 70 %, NDCG@10 ≥ 0.75; every ranked candidate has ≥ 3 evidence-based reasons |
| OBJ-3 | Human control of every hiring-relevant decision | Zero shortlists reach an employer without approval; no automated rejection path |
| OBJ-4 | Trust, privacy, residency | 100 % PII masking before any model call; all data in-Kingdom; no open critical/high pen-test findings |
| OBJ-5 | Measurable end-to-end flow | All eight statuses recorded; six indicators reconcile with source events |
| OBJ-6 | Ownership and portability | Client owns code, accounts, data; full rebuild from Client repo via IaC |

Supporting AI thresholds: matching latency p95 < 5 s on 10,000 profiles; cost per match within the Gate 1 cap; exposure gap ≤ 20 %. TR §94 adds a per-job-family minimum to be set at Gate 1 (`OD-07`).

**Product hypotheses** `[CONFIRMED: TR §157.1]`: prototype — H1 Arabic/English extraction is accurate enough, H2 explained semantic matching beats keyword search, H3 in-Kingdom architecture meets latency and cost, H4 both journeys complete without manual intervention. MVP — establishments fill real vacancies; readable reasons raise reviewer trust and shorten screening; gaps and pathways give seekers a reason to return.

## 6. MVP scope and boundaries

**Delivery shape.** Responsive Arabic-first (RTL) web application, English secondary, in-Kingdom cloud region, invitation-based onboarding of pilot participants (no open registration), current mobile browsers supported, no native apps. `[CONFIRMED: RFP §3.1]`

**Capabilities** `[CONFIRMED: RFP §3.2, Annex A]`

| ID | Capability | Priority |
|---|---|---|
| C1 | Login (SMS OTP, email fallback), four roles, tenant isolation, admin TOTP | P0 |
| C2 | Candidate profile, CV upload/parsing (incl. OCR), skill extraction and candidate review | P0 |
| C3 | Establishments and vacancies, lifecycle, skill confirmation, classification card and localization tag (+) | P0 |
| C4 | Explainable matching, reviewer approval, override log (+), offer-readiness indicator (+) | P0 |
| C5 | Eight-status pipeline, interview scheduling, offers, joining confirmation (+) | P0 |
| C6 | Employer and administration dashboards, six indicators, CSV export | P0 |
| C7 | Per-purpose consent, data-subject rights, hash-chained audit log | P0 |
| C8 | Skills gap and development pathway (Client-approved catalogue) | P1 |
| C9 | SMS and email pipeline notifications | P1 |
| C10 | English interface for seeker and employer journeys (i18n framework itself is P0) | P1 |

The four "minimum differentiation" additions proposed in TR §32 (classification card + localization tag, offer-readiness indicator, joining confirmation, reviewer override log) **are already in RFP v2 Annex A as P0 (+)**. They are therefore treated as `[CONFIRMED]`, which resolves TR's "pending change request" status (CF-07).

## 7. Core business capabilities (domain view)

1. **Identity, access and tenancy** — who you are, what role you hold, which establishment you act for.
2. **Establishment onboarding** — registration, administrator activation, employer users.
3. **Candidate skill profile** — consent, CV ingestion, extraction, seeker-confirmed skills.
4. **Vacancy definition and classification** — structured vacancy, extracted and confirmed skills, four-axis classification card, derived localization tag.
5. **Explainable matching** — eligibility filters, semantic recall, composite score, reasons, versions, offer-readiness indicator.
6. **Human review** — reviewer queue, approve/remove/reorder/add with reason, override preservation, shortlist publication.
7. **Recruitment pipeline** — state machine, interviews, offers, joining confirmation.
8. **Privacy and accountability** — consent, data rights, retention, append-only audit.
9. **Measurement** — six indicators, dashboards, export, AI monitoring.
10. **Reference data** — occupations, job families, skills, economic activities, localization decisions, pathway catalogue.
11. **Skills development link (P1)** — gap and pathway.
12. **Communication (P0 account / P1 pipeline)** — OTP, account email, pipeline notifications.

## 8. Main business workflows `[CONFIRMED: TR §91, RFP Fig. 3]`

| ID | Workflow | Control points |
|---|---|---|
| WF-1 | Vacancy → suggested classification and skills → employer confirmation → publish | Only activated establishments publish (BR-06); only confirmed skills are used |
| WF-2 | Consent → CV upload or manual entry → scan, parse, OCR → PII masking → extraction → seeker reviews skills | No processing before consent (BR-05); masking check at gateway |
| WF-3 | Match run → hard filters → semantic recall → composite score + reasons → reviewer queue → approve/override → shortlist shared → readiness indicator | No employer visibility before approval (BR-01); no auto-rejection (BR-02); LLM never ranks (BR-03); overrides preserved (BR-04) |
| WF-4 | Approved & shared → interview scheduled → interviewed → offer issued → offer accepted → joined (confirmed); closed from any open status with reason | Predefined transitions only, dated and attributed (BR-08) |
| WF-5 | Consent withdrawal → removal from matching steps 7–11 within 24 h | C7 |
| WF-6 | Data-subject request (access, correction, deletion, copy) → tracked to closure | C7 |
| WF-7 | Scoring-configuration change → new version → evaluation harness re-run → release | RFP §5.5 |

## 9. Requirements summary

### 9.1 Functional requirements
All C1–C10 acceptance criteria, BR-01–BR-08, AI scope (RFP §5.1–5.5) and UX requirements (RFP §8). Full mapping with IDs in `02_REQUIREMENTS_TRACEABILITY.md`.

### 9.2 Non-functional requirements `[CONFIRMED: RFP §6–7]`

| ID | Area | Requirement |
|---|---|---|
| N1 | Performance | API p95 < 500 ms at 200 concurrent users (excl. async AI); LCP < 2.5 s on 4G |
| N2 | Scalability | Planning volumes (§10) ×10 by configuration |
| N3 | Availability | 99.5 % monthly |
| N4 | Backup/restore | Daily + PITR; RPO 1 h; RTO 8 h; in-Kingdom |
| N5 | Release/ops | Three environments; automated reversible deploys; runbooks; on-call |
| N6 | Observability | Structured logs without PII, metrics, traces, alerts |
| N7 | Residency | Storage, processing, inference, backups, logs in-Kingdom |
| N8 | AppSec | OWASP ASVS L2; SAST, dependency and container scans in CI; OWASP LLM Top 10 |
| N9 | Encryption | TLS 1.2+; AES-256 at rest; column encryption for identifiers; KMS secrets |
| N10 | Quality | ≥ 70 % automated coverage of core logic; zero open Sev 1–2 |
| N11 | Usability/a11y | Correct RTL; WCAG 2.1 AA; latest two versions of major browsers |
| N12 | Localization | Arabic + English; Gregorian with Hijri display option; Asia/Riyadh |
| N13 | Maintainability | Coding standards, OpenAPI, ADRs, README per module |
| N14 | Licensing | Permissive licences; SBOM. TR adds: MIT/Apache-2.0/BSD/PostgreSQL only inside product; AGPL/SSPL/BSL need prior approval |

Session rules (C1): OTP 6 digits, expires ≤ 5 min, 5 attempts then 15-min lockout, resend ≤ 1 per 60 s; idle timeout 30 min (15 min admin).

## 10. Assumptions and dependencies

**Planning volumes (first 12 months)** `[CONFIRMED: RFP §11.1]`: ≤ 50 establishments × ≤ 10 users; ≤ 1,000 active vacancies; ≤ 50,000 profiles (≤ 5,000 new CVs/month); ≤ 30 reviewers, ≤ 5 admins; 200 concurrent users peak; ≤ 3,000 match runs/month.

**Client dependencies** `[CONFIRMED: RFP §11.2]`: NDA and screen references (week 0); cloud accounts and repos in Client's name (week 1); taxonomy decision (week 3); SMS sender ID registration (start week 3); labelling experts (weeks 4–11); DPIA approval before real personal data (week 30); pilot establishments and UAT users (week 30). *Adjusted 10 Dec 2026:* labelling experts and pilot/UAT users are no longer dependencies (CF-13, CF-14); DPIA applies only before real-data use, outside this stage.

**Blueprint assumptions** (to be validated):

| ID | Assumption | Validated by |
|---|---|---|
| AS-01 | Development uses synthetic data only until DPIA approval | RFP §5.3, §7 |
| AS-02 | Occupation axis uses the Saudi Unified Classification of Occupations; skills use the Saudi Skills Classification with Arabic ESCO as support; programmatic availability unverified | TR §77, A2 deliverable |
| AS-03 | The in-Kingdom cloud provider is not yet chosen; IaC stays provider-neutral where practical | TR §154.1 |
| AS-04 | The localization-decision reference table is curated manually from published sources, with an owner and refresh cycle | TR §77 |
| AS-05 | The RFP's "screen references released after NDA" (four inventories, none approved) are design inputs, not specifications | TR §158.1 |

## 11. Open questions and decisions requiring approval

| ID | Question | Source | Blocks |
|---|---|---|---|
| OD-01 | Who performs review in operation: platform specialist or establishment specialist? (Architecture supports both.) | TR §23, قر-25 | Operating model, permission defaults |
| OD-02 | Default maximum shortlist size shown (proposed 4); is the reviewer list longer than the employer list? | TR §26, قر-24 | Reviewer/employer screens |
| OD-03 | Final pipeline status set and transition permissions (see CF-01) | RFP §3.4 (A1), TR قر-26 | Pipeline module |
| OD-04 | Indicator definitions (six baseline) | RFP §3.5 (A1) | Reporting |
| OD-05 | Model-hosting option A or B; cost cap per match and per month | RFP §4.9, Gate 1 | AI service |
| OD-06 | Taxonomy selection for priority job families | RFP A2, week 3 | Reference data, extraction |
| OD-07 | Per-job-family minimum quality threshold; groups for exposure-gap metric | TR §94, RFP §5.4 | Evaluation |
| OD-08 | Retention periods and data classification scheme | RFP §4.5, TR §75 (DPIA) | Retention jobs |
| OD-09 | ~~Final brand palette and Arabic typeface~~ **Resolved 10 Dec 2026:** Direction A (logo-derived palette, IBM Plex Sans Arabic), approved by Prof. Mamdouh. Outstanding: logo variants L-1…L-7; the Client's brand sign-off if required (قر-27) | TR §160, ت2/قر-27 | Design tokens |
| OD-10 | Whether seekers may browse vacancies and apply directly (regulatory exposure; currently off) | TR §158.3 | Seeker IA |
| OD-11 | Objection/appeal path for seekers and establishments | TR §31 | Not in RFP; CR needed |
| OD-12 | Scoring-configuration rollback and named approver | TR §158.7 | Admin config |
| OD-13 | Reference dataset size for Gate 1 (RFP 40×20 vs TR 50 jobs + 200 CVs) | RFP §5.3, TR §157.3 | Evaluation |
| OD-14 | Who confirms joining: employer only, or employer then seeker? | TR §25 | Pipeline |
| OD-15 | **Accepted by Prof. Mamdouh on 10 Dec 2026 as the provisional baseline (doc 19 §10): delegate + HR officer roles, optional establishment-specialist permission; configurable, Client confirmation still at Gate 1.** Employer sub-roles inside an establishment (HR officer, establishment owner) | TR §23 | Permission matrix |
| OD-16 | Display of fit to employers as categories (high/good/medium) vs numeric score | TR §31 | Shortlist UI |
| OD-17 | Hijri date display: per-user setting or global toggle | RFP N12 | Settings |
| OD-18 | Do seekers see nominations in *Matched (pending review)*, or only from *Approved & shared*? (Default: only from approval.) | RFP §3.1, Fig. 1 | Seeker screens |
| OD-19 | Should reviewers see candidate identifiers before approval, or masked profiles (privacy enhancement)? | TR §30, data minimization | Reviewer screens |
| OD-20 | Digits in UI: Latin (0–9, default) or Arabic-Indic | RFP N12, AUI | Design tokens, formatting |
| OD-21 | Seeker acquisition: invited by the platform, by establishments, or both (Phase 2, doc 15) | 03 §60, pilot guidance | Invitations, consent text |
| OD-22 | Candidate pool scope: platform-wide or each establishment's own candidates (operating model A) | pilot guidance, قر-6 | Matching scope, data access |
| OD-23 | Review service level shown to employers (proposed 2 working days) | 00 §148.4 | Employer copy, reviewer timers |
| OD-24 | Joining dispute routing and "postponed" handling | 00 §53, قر-26 | Pipeline, reviewer tasks |
| OD-25 | May an employer request an additional list after the shortlist? (doc 18) | Lifecycle validation | Vacancy file, review |
| OD-26 | Does accepting one offer affect the seeker's other open nominations? (doc 18) | Lifecycle validation | Pipeline |

UX impact, resolution gate and provisional assumption for every OD: `16_OPEN_DECISIONS_UX_IMPACT.md`.

## 12. Source conflicts and proposed resolutions

| ID | Conflict | Proposed resolution |
|---|---|---|
| CF-01 | **Pipeline statuses.** RFP §3.4: Matched (pending review) → Approved & shared → Interview scheduled → Interviewed → Offer issued → Offer accepted → Joined (confirmed); Closed (reason code) from any open status. TR ق6: Draft, Submitted (seeker consent), Under review, Interview, Offer, Offer accepted/rejected, Joining (joined / did not join / postponed), Closed. | Adopt the **RFP set** (contractual) as the state machine. Carry TR's nuances as reason codes and sub-states: *offer declined*, *no-show / did not join* as Closed reasons; *postponed* as an attribute of Offer accepted with a new expected date. TR "Draft/Submitted" apply only if seeker self-application is enabled (OD-10). Confirm in A1 (OD-03). |
| CF-02 | **Positioning.** Master prompt: "workforce localization capability layer complementing government platforms". RFP: "private skills-based recruitment platform", no government integration, no implied endorsement. | Use RFP wording in product copy; use the localization framing in strategy documents only, without naming or implying government partners. |
| CF-03 | **Where review happens.** RFP: reviewer is a Client-side specialist. TR ق8: review is mandatory but assignable to platform *or* establishment specialist (قر-25). Older screen sets place review inside employer screens. | Model reviewer as an **assignable permission scoped to vacancies**, not an account type; default to Client-side reviewers per RFP; keep reviewer screens separate from employer screens. (ADR-010) |
| CF-04 | **Roles.** TR adds HR officer (role within establishment) and training partner (later). | Four RFP roles only. Inside *Employer*, support an establishment-admin flag for user management (OD-15). Training partner out of scope. |
| CF-05 | **Shortlist size.** UI materials: max 4; quality metric: Precision@5. | Metric stays P@5 on the reference set; display cap is configuration (default 4, OD-02); report a supporting metric at the displayed size. (ADR-017) |
| CF-06 | **Reference dataset size.** RFP: ≥ 40 vacancies × ≥ 20 graded profiles, ≥ 5 job families. TR: 50 jobs, 200 CVs. | RFP governs as the minimum; final size agreed at Gate 1 (OD-13). |
| CF-07 | **Status of the four additions.** TR: "proposed, need change request". RFP v2: in Annex A as P0 (+). | RFP v2 governs: in scope, P0. |
| CF-08 | **Seeker vacancy browsing / direct apply.** Screen materials include "explore opportunities" and "apply". TR flags regulatory exposure and an operating rule of no public vacancy posting. RFP seeker permissions: view own match status and pipeline. | Not built in MVP; architecture leaves a feature flag. Seekers see opportunities **only** after reviewer approval (OD-10). |
| CF-09 | **Palette.** TR palette (#0D2743, #105B96, #18AEAD…) came from a presentation slide, not the logo file. Sampling the supplied logo gives wordmark navy ≈ #0B305E and mark gradient #043D78 → #0880C0 → #14B1B9. | Design tokens use logo-sampled values; TR values kept as references; final approval OD-09. |
| CF-10 | **Appeal path, rules rollback, model description page.** TR proposes; RFP silent. | `[PROPOSED]`; design hooks only (data model leaves room), no MVP build without CR. Exception: the public model description (TR ض4) is a document, delivered with X10. |
| CF-11 | **Older inventories** list driver track, blockchain, loyalty rewards, skill tokens, financial admin, regulatory supervision, contracts, "agents". | Excluded from all horizons (TR §33, §79). Never designed. |
| CF-12 | **Usability testing with real users** (deferred, not removed; doc 21 §11). RFP §8 requires usability testing of the clickable prototype with ≥ 5 representative users per primary journey before Gate 1 design sign-off. Instruction of 10 Dec 2026: no dependency on real participants. | Replace with AI-assisted reviews, simulated personas, automated and adversarial testing (doc 22). **Deviation from RFP §8 to be accepted in writing at Gate 1.** Limitation stated in every round report; genuine user validation kept as a future enhancement |
| CF-13 | **Reference dataset grading** (deferred, not removed; doc 21 §11). RFP §5.3 assumes graded profiles prepared with the Client's labelling experts (weeks 4–11). Instruction: no external human participation. | Synthetic reference dataset generated with a documented grading rubric; grades produced by rubric rules and AI-assisted grading, spot-checked by the technical partner. Gate 2 metrics then measure performance on synthetic data only; they do not prove real-world quality. **Deviation to be accepted at Gate 1** with thresholds set on this basis |
| CF-14 | **UAT** (deferred, not removed; doc 21 §11). RFP Gate 3 requires UAT sign-off with Client users. Instruction: no human UAT as a dependency. | Acceptance testing runs as an automated scenario-based acceptance suite in the UAT environment on synthetic data, with a Client acceptance review of the evidence pack (doc 21 MS-9). RFP commitments (staging, security, pen test, load, restore, go-live, documentation, warranty) unchanged |

## 13. Explicit exclusions `[CONFIRMED: RFP §3.6; TR §33, §87]`

Native mobile apps · any government system integration (adapter ports only) · automated contracts, e-signature, payments, financial management · loyalty rewards, skill tokens · LMS / training management · video interviewing · Google/Microsoft calendar and third-party ATS integration · full A–E occupied-position classification engine (tier 1+) · open public registration · cross-region DR · fine-tuned proprietary models · localization-opportunity dashboard, knowledge-transfer plan, learning plans (extensions) · regulatory supervision dashboard, "AI agents" hub (never).

## 14. Guarantees that hold in every horizon `[CONFIRMED: TR §28, §30]`

- No automated rejection, termination or replacement. Classification is a planning tool.
- Hiring decisions belong to the establishment alone.
- A reviewer correction cannot be cancelled by the algorithm (tested automatically).
- Every override is documented with a reason and periodically reviewed for bias.
- Individuals are never classified A–E.
- Every recommendation shows the disclaimer: «هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة.»
