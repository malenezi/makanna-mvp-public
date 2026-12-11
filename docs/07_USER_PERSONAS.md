# 07 · User Personas

Status: Draft v0.1. Personas are derived only from the four RFP roles (RFP §3.1) and the situations the sources describe (TR §23–§25, §29–§31, §90). Variants inside a persona reflect differences the product must handle, not invented demographics. No persona has been validated with real users yet; RFP §8 requires usability testing with ≥ 5 representative users per primary journey before Gate 1 (UX-05).

| Persona | Role | Experience | Primary device assumption |
|---|---|---|---|
| P1 | Job seeker | Seeker | Mobile browser first |
| P2 | Employer user (HR / recruiter) | Employer | Desktop, sometimes mobile |
| P2b | Hiring decision-maker | Employer | Mobile/desktop, occasional |
| P2c | Establishment account admin | Employer (+flag) | Desktop |
| P3 | Reviewer (specialist) | Reviewer | Desktop, long sessions |
| P4 | Platform administrator | Admin | Desktop |

---

## P1 · Job seeker (الباحث عن عمل)

**Role.** Individual invited to the pilot who wants suitable work. Owns their profile and data.

**Variants the product must serve**
- P1-a has an Arabic CV (possibly scanned PDF).
- P1-b has an English or mixed-language CV.
- P1-c has no CV and enters experience manually.

| Dimension | Content |
|---|---|
| Objectives | Be considered for relevant vacancies; understand why; respond quickly to interviews and offers; keep control of personal data |
| Main activities | Accept invitation, sign in by OTP, grant consents, upload CV or enter profile, confirm/edit extracted skills, track nominations, confirm interview slot, accept/decline offer, confirm joining (OD-14), see skills gap and pathway (P1), withdraw consent, submit data requests |
| Information needs | Which skills the platform recognized and from which CV text; processing status; status of each nomination in plain Arabic; interview times in Riyadh time; what consent covers |
| Pain points (from sources) | Arabic CVs poorly understood by keyword systems; opaque screening; no feedback; fear of misuse of personal data |
| Permissions | Own profile, CV, skills, consents, data requests; own nominations from *Approved & shared* onward (visibility of *Matched (pending review)* is OD-18); respond to interviews and offers. Never sees other candidates, scores of others, or unapproved vacancies |
| Expected outcomes | Accurate skill profile within 60 s of upload; transparent status; interviews/offers handled in-platform; data rights honoured |
| Design implications | Mobile-first forms; staged CV processing feedback; evidence shown next to each skill; never show a raw score without reasons; consent language in plain Arabic; no "rejected" wording — use «لم يُختر» with neutral tone |

## P2 · Employer user — HR / recruiter (ممثل المنشأة)

**Role.** User of an activated establishment who creates vacancies and runs the pipeline. Several per establishment.

| Dimension | Content |
|---|---|
| Objectives | Publish accurate vacancies quickly; receive a trustworthy shortlist; move candidates through interviews and offers; report outcomes |
| Main activities | Register establishment (first user), create vacancy, review extracted skills and classification card, confirm, publish/pause/close, view approved shortlist with reasons, propose interview slots, record interview outcome, issue offer, confirm joining, view dashboard, export CSV |
| Information needs | Is the vacancy ready for matching? What is the offer-readiness state? Why is each candidate on the list (≥ 3 reasons + evidence)? Which model/config version? Where is each candidate in the pipeline? Localization tag with source and date |
| Pain points | Free-text ads lead to poor matches; screening volume; no defensible record of why candidates were shortlisted; uncertainty about which roles fall under localization decisions |
| Permissions | Own establishment's vacancies, confirmed skills, approved shortlists and pipeline only; never unapproved candidates; minimized candidate profile (no data beyond what the shortlist needs) |
| Expected outcomes | Time from publication to approved shortlist is measured and short; interview/offer/joining recorded with dates |
| Design implications | Structured vacancy form with smart defaults; classification card as a confirm step, not a burden; reasons readable without training; clear separation between "system suggestion" and "employer confirmation" |

### P2b · Hiring decision-maker (صاحب قرار التوظيف)
Named person who decides. May only read the shortlist and candidate profiles and record decisions. Needs a concise, mobile-friendly shortlist view with reasons and the disclaimer. Same role (`employer`); whether a read-only sub-role is needed is OD-15.

### P2c · Establishment account admin (مسؤول حساب المنشأة)
First registered user or designated user who invites/deactivates establishment users and maintains the establishment profile. Implemented as a flag on `employer` (OD-15).

## P3 · Reviewer — recruitment specialist (المختص)

**Role.** Client-side specialist (default; OD-01) assigned to vacancies or job families; gatekeeper of every shortlist.

| Dimension | Content |
|---|---|
| Objectives | Approve high-quality shortlists fast; correct the system when it is wrong; leave a defensible record |
| Main activities | Work the review queue; open ranked list; inspect evidence (skills matched/missing, experience, languages, filters applied); approve, remove, reorder, add candidates from pool — each with a reason; publish shortlist; rerun matching when vacancy changes; consult decision history |
| Information needs | Composite score and its five components; ≥ 3 reasons with CV evidence spans; filters applied (BR-07); model and scoring-config versions; overrides already in place; time in queue vs SLA |
| Pain points | Review bottleneck (TR تق-9); opaque scores; algorithm undoing manual corrections; switching between many tabs |
| Permissions | Assigned vacancies only; read candidate data needed for review (masked identifiers until approval is a possible privacy enhancement — OD); cannot edit vacancies or pipeline beyond `matched → approved_shared/closed` |
| Expected outcomes | Queue throughput meets SLA; override rate monitored; zero shortlists published without a reason trail |
| Design implications | Desktop dense workspace with keyboard support; evidence in a side drawer, not a new page; reason entry with preset reason codes + free text; drag-free reorder alternative (move up/down buttons) for accessibility |

## P4 · Platform administrator (المشرف)

**Role.** Client operations and support. MFA mandatory. Every action audited.

| Dimension | Content |
|---|---|
| Objectives | Keep the pilot running safely; onboard establishments; maintain reference data and scoring; answer data-rights requests on time; investigate incidents |
| Main activities | Activate establishments, invite/manage users and reviewers, assign reviews, maintain taxonomy and localization-decision table, publish scoring-config versions, manage consent texts and notification templates, handle DSRs, read/verify the audit log, monitor indicators and AI health (override rate, confidence, drift, cost caps) |
| Information needs | Six indicators with filters; queue SLAs; AI monitoring alerts; cost-cap consumption; DSR deadlines; audit chain status |
| Pain points | Manual reference-data upkeep; balancing configurability with safety |
| Permissions | All admin functions; cannot alter audit entries; role changes and config changes audited; cannot see personal data beyond operational need (data minimization) |
| Expected outcomes | No missed DSR deadlines; cost caps never silently exceeded; audit chain verified daily |
| Design implications | Admin console separated (own host, 15-min idle timeout); destructive or consequential actions behind confirmation dialogs with reason fields |

---

## Personas explicitly not designed

| Not designed | Why |
|---|---|
| Training partner | Later extension (TR §23, §33) |
| Regulatory supervisor / government officer | A private platform does not hold this role (TR §23, ق9) |
| Driver track user | Not in any technical source (TR §163.1) |
| Executive/investor viewer | No requirement; admin dashboard and CSV export cover reporting |
| Public anonymous visitor beyond sign-in | No open registration (RFP §3.1) |
