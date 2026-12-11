# User stories with acceptance criteria · قصص المستخدمين ومعايير القبول

Status: Draft v0.1 (T-00-09, MS-1), 10 Dec 2026. One section per journey (doc 08). Every story traces to requirements (doc 02) and screens (doc 11). Acceptance criteria are written as checks the automated acceptance suite can run (CF-14 approach). Statuses are the provisional RFP set (OD-03); values marked *config* come from doc 16 and are never hard-coded.

Format: **US-ID** · As a *role*, I want *goal*, so that *benefit*. → Requirements · Screens. Then acceptance criteria (AC).

## J-SK-1 · First-time onboarding and skill profile

**US-SK-01** · As an invited seeker, I want to open my invitation and see what MAKANNA is, so that I know who is asking for my data. → C1.8 · SH-05
- AC1 A valid single-use token shows the private-platform statement and privacy summary; no account exists yet.
- AC2 An expired or used token shows «انتهت صلاحية الدعوة.» with a contact path and creates no account.
- AC3 No page states or implies government endorsement.

**US-SK-02** · As a seeker, I want to sign in with a code sent to my mobile, so that I need no password. → C1.1, C1.2 · SH-02, SH-03
- AC1 OTP has 6 digits, expires ≤ 5 min, resend allowed after 60 s.
- AC2 After 5 wrong attempts the account is locked 15 min with a countdown.
- AC3 An unknown number gets the same neutral message as a known one (no enumeration).
- AC4 Email fallback is offered after the resend window.

**US-SK-03** · As a seeker, I want to choose each use of my data separately, so that nothing happens without my consent. → C7.1, BR-05 · SK-01
- AC1 Each purpose has its own switch, off by default; the stored grant carries text version and time.
- AC2 With `cv_processing` off, no CV is parsed (negative test); with `matching` off, the seeker never enters a candidate pool.
- AC3 Each grant creates an audit event.

**US-SK-04** · As a seeker, I want to upload my CV and see progress, so that I know it is being read. → C2.1, C2.2, AI-01 · SK-04
- AC1 PDF or DOCX ≤ 5 MB is accepted; other types and sizes are rejected inline before upload.
- AC2 Staged status shows «يُفحص الملف» → «تُقرأ السيرة» → «تُستخلص المهارات».
- AC3 A file flagged by malware scan is quarantined and the seeker sees «تعذّرت معالجة الملف لأسباب أمنية. ارفع نسخة أخرى.»
- AC4 Skills appear within 60 s for 95 % of uploads (measured).

**US-SK-05** · As a seeker without a CV, I want to enter my experience manually, so that I can still be matched. → C2.4 · SK-03
- AC1 Manual path is offered with equal weight to upload; drafts autosave.

**US-SK-06** · As a seeker, I want to review extracted skills with the CV text that supports each, so that I can correct mistakes. → C2.3, C2.7, AI-02 · SK-05
- AC1 Each skill shows its evidence span and a confidence label; low-confidence skills are flagged.
- AC2 The seeker can edit, remove and add skills from taxonomy search (Arabic-insensitive to أ/ا، ة/ه، ى/ي).
- AC3 Confirming sets the profile match-eligible and emits `candidate.skills_changed`.

## J-SK-2 · Track a nomination and respond

**US-SK-07** · As a seeker, I want a list of my nominations with their status, so that I know where each stands. → C5.1, C4.8 · SK-06
- AC1 Only nominations from *approved_shared* onward appear (OD-18 *config*).
- AC2 Each item shows status badge, vacancy title, establishment name and last update.

**US-SK-08** · As a seeker, I want to see why I was nominated, so that I understand the match. → C4.8, AI-05, AI-08 · SK-07
- AC1 At least three reasons in the seeker's language, each grounded in stored evidence.
- AC2 The disclaimer «هذه توصية آلية مساندة…» is shown and cannot be dismissed.
- AC3 A dated status timeline is shown.

**US-SK-09** · As a seeker, I want to choose an interview slot, so that the interview fits my time. → C5.2 · SK-08
- AC1 Slots are shown in Asia/Riyadh time; Gregorian with optional Hijri.
- AC2 Confirming moves the status to *interview_scheduled* through the predefined transition only.
- AC3 A slot taken meanwhile returns a conflict and the list refreshes.

**US-SK-10** · As a seeker, I want to accept or decline an offer, so that my decision is recorded. → C5.3 · SK-09
- AC1 Accept → *offer_accepted*; decline requires a reason code → *closed (offer_declined)*.
- AC2 Accepting one offer does not change other nominations (OD-26 open: no cross-nomination behaviour).

**US-SK-11** · As a seeker, I want to confirm that I joined, so that the outcome is verified. → C5.4, C5.5 · SK-10
- AC1 Available only if joining confirmation is enabled (OD-14 *config*); the employer's confirmation sets *joined*.

**US-SK-12** · As a seeker, I want to withdraw from a nomination, so that I am not pursued for a job I no longer want. → C5.1 · SK-07
- AC1 Confirmation dialog with reason; status → *closed (withdrawn)*; employer view updates.

## J-SK-3 · Edit skills and trigger re-matching

**US-SK-13** · As a seeker, I want my skill changes to update my matches, so that new skills count. → C2.5, C2.6 · SK-05
- AC1 Saving records provenance and emits `candidate.skills_changed`.
- AC2 Re-matching completes within 15 min; reviewers see an "updated" marker.
- AC3 Reviewer overrides on that candidate persist (BR-04).

## J-SK-4 · Withdraw consent and exercise data rights

**US-SK-14** · As a seeker, I want to withdraw a consent, so that my data stops being used. → C7.1, C7.2 · SK-12
- AC1 Withdrawal is recorded with time and audited; the seeker sees «قيد التنفيذ» until propagation ends.
- AC2 Within 24 h the candidate is absent from matching steps 7–11 and embeddings are purged (monitored SLA).
- AC3 Handling of open nominations follows a Client decision; nothing is built until it is made.

**US-SK-15** · As a seeker, I want to request access, correction, deletion or a copy of my data, so that I can exercise my rights. → C7.3 · SK-12, SK-13
- AC1 A request gets a reference number and due date; status moves مستلم → قيد المعالجة → مكتمل / مرفوض مع السبب.
- AC2 A duplicate open request links to the existing one.

## J-SK-5 · Skills gap and pathway (P1)

**US-SK-16** · As a seeker, I want to see which required skills I lack for a vacancy and a way to learn them, so that I can improve. → C8.1, C8.2 · SK-11
- AC1 Missing required skills are listed with at least one approved pathway (title, provider as text, duration, link).
- AC2 No enrolment or LMS function exists.

## J-EM-1 · Establishment onboarding and activation

**US-EM-01** · As an invited establishment user, I want to register my establishment, so that we can recruit. → C1.7, C3.1 · SH-05, EM-01
- AC1 Required fields validated; status becomes *pending_activation*; the first user gets the establishment-admin flag.
- AC2 A duplicate commercial registration number goes to admin resolution.

**US-EM-02** · As an establishment user awaiting activation, I want to know what I can do now, so that I am not blocked. → BR-06 · EM-02
- AC1 Drafting vacancies is allowed; publishing is blocked with an explanation until activation.

## J-EM-2 · Create, classify and publish a vacancy

**US-EM-03** · As an employer, I want to write a vacancy and get suggested skills and classification, so that setup is fast. → C3.2, C3.3, AI-03 · EM-05, EM-06
- AC1 Drafts autosave; extraction suggests required and preferred skills, occupation, job family and level.
- AC2 If extraction fails, manual skill entry is available.

**US-EM-04** · As an employer, I want to confirm the classification card and skills, so that matching uses what I approved. → C3.4, C3.5, C3.6, BR-06 · EM-06
- AC1 The card shows four axes; the localization tag is derived and shows its source and date.
- AC2 Confirmation sets `confirmed_at` and is audited; only confirmed skills reach the matcher.

**US-EM-05** · As an employer, I want to publish, pause or close a vacancy, so that matching runs only when I want. → C3.7 · EM-07
- AC1 Publish only when the establishment is active and skills are confirmed; emits `vacancy.ready_for_matching`.
- AC2 Pause or close stops matching; close requires a reason.

## J-EM-3 · From approved shortlist to confirmed joining

**US-EM-06** · As an employer, I want to see only reviewer-approved candidates, so that I get a vetted list. → BR-01, C4.2, C4.6 · EM-07
- AC1 The shortlist tab shows only candidates in *approved_shared* or later (negative test with direct API and SQL under the app role).
- AC2 The offer-readiness indicator shows ready / near / gap (N, k *config*).

**US-EM-07** · As an employer, I want each candidate's reasons and evidence, so that I can decide whom to interview. → C4.8 · EM-08
- AC1 Minimized profile; at least three reasons with evidence; model and configuration versions; disclaimer.
- AC2 The employer sees a fit marker, never the numeric score (reviewer-only).

**US-EM-08** · As an employer, I want to propose interview slots and record outcomes, so that the pipeline stays current. → C5.2 · EM-09
- AC1 Proposing slots leaves the status unchanged until the candidate confirms; recording the interview sets *interviewed*.

**US-EM-09** · As an employer, I want to issue an offer or close with a reason, so that outcomes are documented. → C5.3, BR-02 · EM-10
- AC1 *offer_issued* or *closed (not_selected)* with a reason code; the system never closes a nomination by itself except through data-rights flows.

**US-EM-10** · As an employer, I want to confirm joining with a date, so that the hire is recorded. → C5.4 · EM-11
- AC1 *joined* with date, or *closed (no_show)*.

## J-EM-4 · Monitor indicators and export

**US-EM-11** · As an employer, I want my establishment's six indicators with filters and export, so that I can report progress. → C6.1, C6.4 · EM-03
- AC1 Filters: period, job family, localization tag; freshness stamp shown; data ≤ 15 min old.
- AC2 CSV export contains only own-establishment data.

## J-EM-5 · Manage establishment users

**US-EM-12** · As an establishment admin, I want to invite and deactivate users, so that access stays current. → C1.6 · EM-12
- AC1 Invites by phone or email; deactivation audited; the last establishment admin cannot deactivate themself.
- AC2 Roles available follow the provisional OD-15 baseline (delegate, HR officer, optional specialist permission) as configuration.

## J-RV-1 · Review a ranked list and publish the shortlist

**US-RV-01** · As a reviewer, I want a queue of my assigned vacancies sorted by SLA, so that I work in the right order. → C4.1 · RV-01
- AC1 Only assigned vacancies appear; badges for new and updated after rematch.

**US-RV-02** · As a reviewer, I want the ranked list with scores, components, reasons, filters and versions, so that I can judge each candidate. → C4.2, AI-04, BR-03, BR-07 · RV-02
- AC1 Final rank, composite score and component bars, at least three reasons, applied eligibility filters, model and config versions, disclaimer.
- AC2 Candidates below the family threshold (OD-07 *config*) are in a collapsed section, never hidden.

**US-RV-03** · As a reviewer, I want to inspect the evidence for a candidate, so that I can verify the reasons. → C4.2 · RV-03
- AC1 Drawer shows matched and missing skills with CV spans, experience and languages.

**US-RV-04** · As a reviewer, I want to approve, remove or reorder candidates with a reason, so that my judgment is recorded. → C4.3, C4.4, BR-04 · RV-02
- AC1 Every decision requires a reason code; overrides are stored and audited.

**US-RV-05** · As a reviewer, I want to publish the shortlist, so that the employer receives approved candidates. → BR-01 · RV-05
- AC1 Confirmation states how many candidates go to the employer; their applications move to *approved_shared*.
- AC2 Partial publishing is allowed; later approvals create additional shares.

## J-RV-2 · Add a candidate from the pool

**US-RV-06** · As a reviewer, I want to add a consenting candidate the system did not rank, so that good candidates are not missed. → C4.3 · RV-04
- AC1 Search by skill, job family and location returns consenting candidates only.
- AC2 The added candidate gets computed score and reasons; the reviewer's reason is recorded.

## J-RV-3 · Re-match with preserved overrides

**US-RV-07** · As a reviewer, I want re-matching to keep my corrections, so that the algorithm cannot undo them. → C4.5, BR-04 · RV-02
- AC1 After a new match run, removed stay removed, added stay added and pinned positions hold (automated regression test).

## J-AD-1…7 · Administration

**US-AD-01** · As an admin, I want to activate or reject establishments and invite users, so that only vetted participants join. → C1.6, C1.7, SEC-06 · AD-02, AD-03
- AC1 Activation or rejection with reason is audited; admin roles require an existing admin's grant and TOTP.

**US-AD-02** · As an admin, I want to assign reviewers per vacancy or job family, so that every list gets reviewed. → C4.1 · AD-04
- AC1 A published vacancy without an assignee raises an alert on AD-01.

**US-AD-03** · As an admin, I want to handle data-subject requests to closure, so that we meet our obligations. → C7.3 · AD-09
- AC1 Export, correction and deletion saga with per-store progress; closure outcome visible to the seeker.

**US-AD-04** · As an admin, I want to search the audit log and verify its chain, so that I can investigate. → C7.4, BR-08 · AD-10
- AC1 Filters by actor, entity, action, period, establishment; chain verification reports intact or broken; no edit action exists.

**US-AD-05** · As an admin, I want indicators, queue health and AI health in one place, so that I can act early. → C6.2, C6.4, AI-13, AI-14 · AD-01, AD-07
- AC1 SLA breaches, unassigned vacancies, withdrawal propagation status, override rate, confidence, drift and cost vs caps are shown.

**US-AD-06** · As an admin, I want to import a taxonomy version with a diff preview, so that reference data changes safely. → C8.2, TR-04 · AD-05
- AC1 Validate → diff → publish; publishing triggers re-embedding; no deployment needed.

**US-AD-07** · As an admin, I want to publish a scoring configuration only after evaluation, so that quality is protected. → AI-06, AI-11, C9.2 · AD-06, AD-11
- AC1 A new version runs the harness on the development set; the report and named approver are stored with the version.

## Cross-cutting stories

**US-X-01** · As any user, I want an idle session to end safely, so that a shared device does not expose my data. → C1.3 · SH-07
- AC1 Session ends after 30 min idle (admin 15 min, *config*); the session-expired state offers sign-in.

**US-X-02** · As the Client, I want every endpoint protected by role and tenant, so that no user sees another establishment's data. → C1.4, C1.5 · —
- AC1 A generated test exists for every OpenAPI operation × role and CI fails on a missing permission row.
- AC2 Cross-tenant negative suite passes through the API and through direct SQL under the app role.

**US-X-03** · As the Client, I want personal data masked before any model call and model cost capped, so that privacy and budget are protected. → C4.7, AI-14 · AD-07
- AC1 100 % masking recall on the independent test set; the gateway refuses unmasked payloads.
- AC2 Alert at 80 % of the cap; stop with template fallback at 100 %.

**US-X-04** · As an employer or admin, I want indicators computed from recorded events and refreshed often, so that figures are real and current. → C6.3, C6.5 · EM-03, AD-01
- AC1 Indicators come from recorded events (fixture test with seeded events), never constants.
- AC2 Refresh ≤ 15 min; freshness stamp shown; alert when stale.

**US-X-05** · As a seeker, I want SMS or email when my nomination changes, so that I respond on time. → C9.1 · SH-06
- AC1 Sent only to users who consented to that channel; p95 delivery ≤ 5 min.
- AC2 Messages contain no CV or match details.

**US-X-06** · As a seeker or employer who prefers English, I want every screen in English, so that I can use the platform fully. → C10.1, C10.2 · all SK, EM
- AC1 The build fails on a missing translation key; English renders LTR with SSR `lang` and `dir`.

## Coverage check

| Journey | Stories | Requirements covered |
|---|---|---|
| J-SK-1 | US-SK-01…06 | C1.1, C1.2, C1.8, C2.1–C2.4, C2.7, C7.1, BR-05, AI-01, AI-02 |
| J-SK-2 | US-SK-07…12 | C4.8, C5.1–C5.5, AI-05, AI-08 |
| J-SK-3 | US-SK-13 | C2.5, C2.6, BR-04 |
| J-SK-4 | US-SK-14, 15 | C7.1–C7.3 |
| J-SK-5 | US-SK-16 | C8.1, C8.2 |
| J-EM-1 | US-EM-01, 02 | C1.7, C3.1, BR-06 |
| J-EM-2 | US-EM-03…05 | C3.2–C3.7, AI-03, BR-06 |
| J-EM-3 | US-EM-06…10 | C4.2, C4.8, C5.2–C5.4, BR-01, BR-02 |
| J-EM-4 | US-EM-11 | C6.1, C6.4 |
| J-EM-5 | US-EM-12 | C1.6 |
| J-RV-1 | US-RV-01…05 | C4.1–C4.4, BR-01, BR-03, BR-04, BR-07 |
| J-RV-2 | US-RV-06 | C4.3 |
| J-RV-3 | US-RV-07 | C4.5, BR-04 |
| J-AD-1…7 | US-AD-01…07 | C1.6, C1.7, C4.1, C6.2, C6.4, C7.3, C7.4, C8.2, C9.2, AI-06, AI-11, AI-13, AI-14, TR-04, SEC-06, BR-08 |

Cross-cutting stories US-X-01…06 cover C1.3–C1.5, C4.7, C6.3, C6.5, C9.1, C10.1 and C10.2. Every C-requirement in doc 02 is referenced by at least one story (checked by script on 10 Dec 2026).
