# 08 · User Journeys

Status: Draft v0.1. Journeys implement the workflows WF-1…WF-7 (doc 01 §8) and RFP Figure 3. Screen IDs refer to `11_SCREEN_CATALOG.md`. Every journey respects BR-01…BR-08; where a step is a control point it is marked **[CONTROL]**.

## Journey index

| ID | Journey | Persona | Priority | Capabilities |
|---|---|---|---|---|
| J-SK-1 | First-time onboarding and skill profile | P1 | P0 | C1, C2, C7 |
| J-SK-2 | Track a nomination and respond (interview, offer, joining) | P1 | P0 | C5, C9 |
| J-SK-3 | Edit skills and trigger re-matching | P1 | P0 | C2 |
| J-SK-4 | Withdraw consent and exercise data rights | P1 | P0 | C7 |
| J-SK-5 | Understand a skills gap and pathway | P1 | P1 | C8 |
| J-EM-1 | Establishment onboarding and activation | P2c, P4 | P0 | C1, C3 |
| J-EM-2 | Create, classify and publish a vacancy | P2 | P0 | C3 |
| J-EM-3 | From approved shortlist to confirmed joining | P2, P2b | P0 | C4, C5 |
| J-EM-4 | Monitor indicators and export | P2 | P0 | C6 |
| J-EM-5 | Manage establishment users | P2c | P0 | C1 |
| J-RV-1 | Review a ranked list and publish the shortlist | P3 | P0 | C4 |
| J-RV-2 | Add a candidate from the pool | P3 | P0 | C4 |
| J-RV-3 | Re-match with preserved overrides | P3 | P0 | C4 |
| J-AD-1 | Activate an establishment and invite users | P4 | P0 | C1 |
| J-AD-2 | Assign reviewers | P4 | P0 | C4 |
| J-AD-3 | Handle a data-subject request | P4 | P0 | C7 |
| J-AD-4 | Investigate with the audit log | P4 | P0 | C7 |
| J-AD-5 | Monitor indicators, queues and AI health | P4 | P0 | C6, AI-13, AI-14 |
| J-AD-6 | Maintain reference data and pathway catalogue | P4 | P0 / P1 | C3, C8 |
| J-AD-7 | Publish a scoring configuration or a notification template | P4 | P0 / P1 | AI-06, C9 |

---

## J-SK-1 · First-time onboarding and skill profile

1. **Entry point.** Invitation SMS/email with a single-use link (no open registration, C1.8).
2. **Objective.** Get a confirmed skill profile that can be matched.
3. **Steps and interactions**

| # | Step | Screen | Data | System response |
|---|---|---|---|---|
| 1 | Open invitation link | SH-05 | invitation token | Validates token; shows what MAKANNA is (private platform, human-approved matching), privacy summary |
| 2 | Enter mobile number (pre-filled if invited by phone) | SH-02 | phone | Sends 6-digit OTP (rate-limited) |
| 3 | Enter OTP | SH-03 | OTP | Verifies; creates account with `seeker` role; idle timeout 30 min |
| 4 | Review and grant consents per purpose **[CONTROL BR-05]** | SK-01 | consent purposes + text versions | Records each consent with version and time; explains what is not done without consent |
| 5 | Choose: upload CV or enter manually | SK-02 (first-run state) | — | Shows both paths equally |
| 6a | Upload PDF/DOCX ≤ 5 MB | SK-04 | file | Client checks type/size; presigned upload; staged status: «يُفحص الملف» → «تُقرأ السيرة» → «تُستخلص المهارات» |
| 6b | Manual entry of experience, qualifications, languages, preferences | SK-03 | structured fields | Inline validation; autosave drafts |
| 7 | Review extracted skills, each with CV evidence and confidence; edit, remove, add from taxonomy search | SK-05 | candidate skills | Skills appear ≤ 60 s for 95 % of uploads; low-confidence skills flagged for attention |
| 8 | Confirm skills | SK-05 | — | Profile becomes match-eligible; event `candidate.skills_changed`; home shows "profile ready" |

4. **Screens.** SH-05, SH-02, SH-03, SK-01, SK-02, SK-03, SK-04, SK-05.
5. **Data required.** Phone (or email fallback), consents, CV file or manual entries, preferences (location, contract type).
6. **System responses.** See table; every consent and skill change audited.
7. **Decision points.** CV vs manual; which consents (matching requires `cv_processing` + `matching`); accept/edit/remove each skill.
8. **Exceptions and error states**

| Case | Handling (copy per doc 10 §8) |
|---|---|
| Invitation expired/used | «انتهت صلاحية الدعوة.» + contact path; no account created |
| OTP wrong / expired / 5 attempts | Remaining attempts shown; lockout 15 min with countdown; resend after 60 s |
| SMS not received | Email fallback offered after resend window |
| File too large / wrong type | Inline: «الحد الأقصى لحجم الملف 5 ميغابايت، بصيغة PDF أو DOCX.» |
| Malware detected | File quarantined; «تعذّرت معالجة الملف لأسباب أمنية. ارفع نسخة أخرى.» |
| Scan unreadable / OCR poor | Offer manual entry; keep partial skills |
| Extraction > 60 s | Keep status; seeker may leave; notify when ready (P1) or show on next visit |
| No skills extracted | Empty state with "add skills manually" |
| Consent declined for CV processing | Manual entry path still available; matching requires `matching` consent — explained neutrally |

9. **Completion criteria.** Account exists; consents recorded; ≥ 1 confirmed skill; profile flagged match-eligible.

**First-time experience notes.** Never more than one primary action per screen; progress indicator (3 steps: الموافقات، السيرة، المهارات); the seeker can stop after any step and resume from home.

## J-SK-2 · Track a nomination and respond

1. **Entry.** Notification (P1) or Home → «ترشيحاتي».
2. **Objective.** Know where each nomination stands and respond on time.
3. **Steps**

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Open nominations list | SK-06 | Lists nominations from *Approved & shared* onward (OD-18), each with status badge, vacancy title, establishment name, last update date |
| 2 | Open nomination | SK-07 | Status timeline (dated); vacancy summary; reasons in seeker's language + disclaimer; skills gap link (P1) |
| 3 | Interview proposed → choose a slot | SK-08 | Shows employer-proposed slots in Riyadh time (Gregorian, Hijri optional); confirming moves status to *Interview scheduled* **[CONTROL predefined transition]** |
| 4 | Offer issued → accept or decline | SK-09 | Shows offer record; accept → *Offer accepted*; decline requires reason code → *Closed (offer_declined)* |
| 5 | Joining → confirm (if enabled, OD-14) | SK-10 | Records seeker confirmation; employer confirmation sets *Joined (confirmed)* |
| 6 | Withdraw from a nomination (any open status) | SK-07 | Confirmation dialog with reason → *Closed (withdrawn)* |

7. **Decision points.** Slot choice; accept/decline; withdraw.
8. **Exceptions.** No slot fits → "request other times" (sends message to employer; P1 notification) — `[PROPOSED]` minimal: free-text note on the interview record; slot no longer available (409) → refresh slots; offer expired (if expiry set) → read-only; status changed concurrently → optimistic concurrency message «تغيّرت حالة الترشيح. حدّث الصفحة.»
9. **Completion.** Nomination reaches *Joined (confirmed)* or *Closed* with reason.

## J-SK-3 · Edit skills and trigger re-matching

Entry: SK-05 from home or profile. Steps: edit/add/remove skill (SK-05) → save → system records provenance, emits `candidate.skills_changed` → rematch within 15 min (C2.6) → if a vacancy's ranked list changes, reviewer sees "updated" marker; preserved overrides apply (BR-04). Exceptions: removing all skills → warning that matching stops; taxonomy term not found → free-text suggestion stored for admin review (`[PROPOSED]`, not matched until mapped). Completion: new MatchRun(s) created for affected published vacancies.

## J-SK-4 · Withdraw consent and exercise data rights

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Open privacy centre | SK-12 | Lists consents with grant dates and text versions; DSR list with statuses |
| 2 | Withdraw a consent | SK-12 (dialog) | Explains effect (e.g. removal from matching within 24 h; open nominations affected per OD); on confirm records withdrawal **[CONTROL C7.2]**; propagation job starts; status «قيد التنفيذ» until done |
| 3 | Submit a request (access, correction, deletion, copy) | SK-13 | Creates DSR with reference number and due date |
| 4 | Track request | SK-12 | Status: مستلم → قيد المعالجة → مكتمل / مرفوض مع السبب |

Exceptions: deletion while in *Offer accepted* → admin review required (legal retention); duplicate open request → link to existing. Completion: withdrawal propagated (≤ 24 h, monitored) or DSR closed.

## J-SK-5 · Understand a skills gap and pathway (P1)

Entry: SK-07 «فجوة المهارات» link or SK-11 from home. Shows missing required skills for that vacancy and ≥ 1 pathway from the approved catalogue (title, provider name as text, duration, link). No enrollment, no LMS. Exception: no catalogue match → «لا يتوفر مسار مقترح لهذه المهارة حاليًا.» Completion: seeker has viewed gap + pathway (analytics event, no PII).

---

## J-EM-1 · Establishment onboarding and activation

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Admin sends establishment invitation (J-AD-1) | AD-02 | Invitation to first establishment user |
| 2 | Employer opens link, signs in by OTP | SH-05, SH-02, SH-03 | Account with `employer` role + establishment-admin flag |
| 3 | Complete establishment registration (name, CR number as text, economic activity, size band, city, contact) | EM-01 | Validates; status `pending_activation` |
| 4 | Waits for activation | EM-02 | Explains what is possible now (draft vacancies) and what is not (publishing) **[CONTROL BR-06]** |
| 5 | Admin activates (J-AD-1) | AD-02 | Status `active`; employer notified (email P0) |

Exceptions: duplicate establishment (same CR) → admin resolution; activation rejected → reason shown, editable. Completion: establishment `active`.

## J-EM-2 · Create, classify and publish a vacancy

| # | Step | Screen | Data | System response |
|---|---|---|---|---|
| 1 | New vacancy | EM-04 → EM-05 | title, description, location, contract type, experience, qualifications, languages | Draft autosaved |
| 2 | Request extraction | EM-05 | description | Async extraction: required/preferred skills, suggested occupation and job family, level |
| 3 | Review classification card and skills | EM-06 | suggestions | Shows four axes: occupation (suggested, confirm), skills (confirm/edit/importance), level (from fields), establishment context (from profile, read-only); localization tag derived with «معلومة إرشادية، لا مشورة نظامية» + source + update date |
| 4 | Confirm skills and classification **[CONTROL C3.5]** | EM-06 | — | `confirmed_at` set; audit |
| 5 | Publish | EM-07 | — | Allowed only if establishment active and confirmation done; status `published`; `vacancy.ready_for_matching` emitted; readiness indicator shows «قيد المطابقة» |
| 6 | Pause / close later | EM-07 | reason (close) | Lifecycle transitions; matching stops on pause/close |

Decision points: accept/edit suggested occupation; mark required vs preferred. Exceptions: extraction fails → manual skill entry; occupation not in taxonomy → choose nearest + flag for admin; editing a published vacancy's skills → requires re-confirmation and triggers rematch; publish blocked (inactive establishment / unconfirmed) → explicit reason. Completion: vacancy `published` with confirmed skills and classification.

## J-EM-3 · From approved shortlist to confirmed joining

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Notified that a shortlist is ready (P1) or opens vacancy | EM-07 | Shortlist tab shows approved candidates only **[CONTROL BR-01]**; readiness indicator (ready / near / gap) |
| 2 | Open a candidate | EM-08 | Minimized profile; ≥ 3 reasons with evidence; versions; disclaimer |
| 3 | Propose interview slots | EM-09 | Slots sent to candidate; status unchanged until candidate confirms |
| 4 | Record interview held | EM-09 | *Interviewed* |
| 5 | Decide: issue offer or not selected | EM-10 / EM-07 | *Offer issued* or *Closed (not_selected)* with reason |
| 6 | Candidate responds (J-SK-2) | — | *Offer accepted* or *Closed (offer_declined)* |
| 7 | Confirm joining with date | EM-11 | *Joined (confirmed)* — indicator 6; or *Closed (no_show)* |

Decision points: which candidates to interview; offer or not; joining confirmation. Exceptions: candidate withdraws → status updates live; shortlist empty → readiness «فجوة عرض» with explanation (no candidates near; reviewer may still add); employer tries to access an unapproved candidate via URL → 404 (not 403, to avoid leaking existence). Completion: each shortlisted application ends *Joined* or *Closed*.

## J-EM-4 · Monitor indicators and export
Entry: EM-03 (employer home). Shows the six indicators for own establishment with filters (period, job family, localization tag), freshness stamp («آخر تحديث قبل 7 دقائق»), and CSV export. Exceptions: no data → empty state explaining when indicators appear; stale > 15 min → warning badge. Completion: viewed / exported.

## J-EM-5 · Manage establishment users
Establishment admin (P2c) invites users by phone/email, deactivates users (EM-12). Exceptions: last establishment admin cannot deactivate self. Completion: user invited/deactivated; audited.

---

## J-RV-1 · Review a ranked list and publish the shortlist

| # | Step | Screen | Data | System response |
|---|---|---|---|---|
| 1 | Open review queue | RV-01 | assigned vacancies | Items sorted by SLA; badges: new, updated after rematch |
| 2 | Open ranked list | RV-02 | results | Candidates ordered by final rank; composite score, component bars, ≥ 3 reasons, filters applied, model + config versions, disclaimer |
| 3 | Inspect evidence | RV-03 (drawer) | profile, CV spans | Matched/missing skills with spans; experience; languages; gap (P1) |
| 4 | Approve / remove / reorder **[CONTROL C4.3]** | RV-02 | reason code + note | Each decision requires reason; overrides stored (BR-04) |
| 5 | Publish shortlist **[CONTROL BR-01]** | RV-05 (dialog) | summary | Confirms N candidates go to employer; applications → *Approved & shared*; non-approved results stay *Matched* or are closed `not_approved` when reviewer explicitly removes; readiness computed; audit |

Decision points: include/exclude/position each candidate; when to publish (partial publish allowed: additional approvals later create additional shares). Exceptions: list empty (no candidates pass filters) → shows filters that eliminated most candidates (counts only) and suggests reviewing vacancy with employer; vacancy paused/closed meanwhile → read-only; concurrent reviewer → lock indicator. Completion: shortlist published with reasons for every decision.

## J-RV-2 · Add a candidate from the pool
RV-02 → «إضافة مرشح» → RV-04 search (by skill, job family, location; consenting candidates only) → select → system computes score/reasons for that candidate (so the employer still sees ≥ 3 reasons) → reviewer enters reason → candidate appears with "added by reviewer" marker → preserved as override. Exception: candidate lacks `matching` consent → not searchable.

## J-RV-3 · Re-match with preserved overrides
Trigger: vacancy skills re-confirmed, candidate skills changed, new scoring config, or reviewer clicks «إعادة المطابقة». New MatchRun; final rank = system rank adjusted by active overrides (removed stay removed, added stay added, pinned positions respected). RV-02 shows diff markers (new, moved, no longer matching). RV-06 shows decision history. Completion: list reviewed again if changed; already-shared candidates are never silently withdrawn.

---

## J-AD-1 · Activate an establishment and invite users
AD-02: list with status filter → open pending establishment → review details → activate (or reject with reason) → audit. AD-03: invite users (seeker batch invites for pilot via CSV `[RECOMMENDED]`, employer, reviewer, admin); admin role grants require existing admin + TOTP; first admin login forces TOTP enrolment (SH-04).

## J-AD-2 · Assign reviewers
AD-04: assign reviewer(s) per vacancy or job family; see queue load and SLA per reviewer; reassign. Exception: vacancy published with no assignee → alert on AD-01.

## J-AD-3 · Handle a data-subject request
AD-09: queue sorted by due date → open → verify requester (authenticated seeker) → act: export copy (JSON/PDF), apply correction, run deletion saga (shows per-store progress) → close with outcome; seeker sees status. Exceptions: legal hold / active offer → documented refusal or deferral with reason.

## J-AD-4 · Investigate with the audit log
AD-10: filter by actor, entity, action, period, establishment → view event detail (before/after, reason, versions) → run chain verification → export evidence. No edit actions exist.

## J-AD-5 · Monitor indicators, queues and AI health
AD-01: six indicators with filters + operational tiles (review queue SLA breaches, vacancies without assignee, consent-withdrawal propagation status, stale data). AD-07: override rate, extraction confidence distribution, score drift, cost consumption vs caps (80 % alert, 100 % stop) per period.

## J-AD-6 · Maintain reference data and pathway catalogue
AD-05: import taxonomy version (validate → diff preview → publish); edit localization-decision rows with source and update date; AD-12 (P1): manage approved pathways mapped to skills. Publishing a taxonomy version triggers skill re-embedding; existing candidate skills keep their version until re-mapped.

## J-AD-7 · Publish a scoring configuration or notification template
AD-06: draft new weights → run evaluation (harness on dev set) → review report → publish version (named approver recorded). Rollback is `[PROPOSED]` (OD-12). AD-11 (P1): edit bilingual template → preview with sample data → publish version.

---

## Cross-journey edge cases

| Case | Behaviour |
|---|---|
| Session idle timeout | SH-07 session-expired page; unsaved forms preserved locally where safe (no personal data in localStorage — use in-memory draft + server autosave) |
| Permission denied | SH-07 with neutral message; never reveal whether a resource exists |
| Offline / network loss (mobile) | Non-blocking banner; retries for idempotent requests |
| Language switch mid-journey | Keeps route and state; direction switches via navigation (SSR), not client toggle |
| Cost cap reached | Extraction/matching jobs queue; reviewer and admin see «المعالجة مؤجلة مؤقتًا»; seeker sees normal "processing" with longer estimate |
