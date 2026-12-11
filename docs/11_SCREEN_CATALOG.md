# 11 · Screen Catalog

Status: Draft v0.1. Validated against RFP §3 and TR §159 (screen baseline groups). The four existing screen inventories (TR §158.1) are design inputs only; none is approved. Screens the sources exclude are listed in §7.

**Common to every screen (not repeated below):** five states — loading (skeleton), empty, error (retry + correlation ID), success, permission denied (SH-07) (UX-02); Arabic RTL default and English LTR; header with logo, language switch, account menu; WCAG 2.1 AA; analytics events without PII. "Responsive" notes only state what changes.

Field legend: **Mod** module · **User** primary persona · **Purpose** · **Entry** · **Components** · **Data** · **Actions** · **Nav** navigation · **Validation** · **States** screen-specific loading/error behaviour · **Responsive**.

## Summary

| ID | Arabic | English | Mod | User | Priority |
|---|---|---|---|---|---|
| SH-01 | الصفحة التعريفية | Landing | F01 | All | P0 |
| SH-02 | تسجيل الدخول | Sign in | M01 | All | P0 |
| SH-03 | رمز التحقق | OTP verification | M01 | All | P0 |
| SH-04 | التحقق بخطوتين للمشرف | Admin two-factor | M01 | P4 | P0 |
| SH-05 | قبول الدعوة | Accept invitation | M01 | P1, P2c, P3, P4 | P0 |
| SH-06 | الإعدادات | Settings | M01, M10 | All | P0 (notif. prefs P1) |
| SH-07 | حالات النظام | System states (session expired, denied, not found, error) | F01 | All | P0 |
| SH-08 | كيف تعمل المطابقة والخصوصية | How matching works & privacy notice | F01 | All | P0 |
| SK-01 | الموافقات | Consents (first run) | M09 | P1 | P0 |
| SK-02 | الرئيسية | Seeker home | M03, M08 | P1 | P0 |
| SK-03 | الملف الشخصي | Profile | M03 | P1 | P0 |
| SK-04 | رفع السيرة الذاتية | CV upload & processing | M03, A01 | P1 | P0 |
| SK-05 | مهاراتي | My skills | M03, M05 | P1 | P0 |
| SK-06 | ترشيحاتي | My nominations | M08 | P1 | P0 |
| SK-07 | تفاصيل الترشيح | Nomination detail | M08, M06 | P1 | P0 |
| SK-08 | اختيار موعد المقابلة | Choose interview slot | M08 | P1 | P0 |
| SK-09 | الرد على العرض | Respond to offer | M08 | P1 | P0 |
| SK-10 | تأكيد المباشرة | Confirm joining | M08 | P1 | P0 (OD-14) |
| SK-11 | فجوة المهارات | Skills gap & pathway | M13 | P1 | P1 |
| SK-12 | الخصوصية | Privacy centre | M09 | P1 | P0 |
| SK-13 | طلب بيانات | New data request | M09 | P1 | P0 |
| EM-01 | تسجيل المنشأة | Establishment registration | M02 | P2c | P0 |
| EM-02 | بانتظار التفعيل | Pending activation | M02 | P2 | P0 |
| EM-03 | لوحة المنشأة | Employer dashboard | M11 | P2 | P0 |
| EM-04 | الوظائف | Vacancies | M04 | P2 | P0 |
| EM-05 | بيانات الوظيفة | Vacancy editor | M04 | P2 | P0 |
| EM-06 | التصنيف والمهارات | Classification & skills confirmation | M04, M05 | P2 | P0 |
| EM-07 | ملف الوظيفة | Vacancy File (summary · classification · shortlist · pipeline · decision record), the central employer object (doc 17 §5.1) | M04, M06, M08 | P2, P2b | P0 |
| EM-08 | ملف المرشح | Candidate (approved) | M03, M06 | P2, P2b | P0 |
| EM-09 | المقابلة | Interview scheduling & outcome | M08 | P2 | P0 |
| EM-10 | العرض الوظيفي | Offer | M08 | P2 | P0 |
| EM-11 | تأكيد المباشرة | Joining confirmation | M08 | P2 | P0 |
| EM-12 | مستخدمو المنشأة | Establishment users; nominate establishment specialists when operating model A/H is enabled (doc 19) | M01, M02 | P2c | P0 |
| EM-13 | ملف المنشأة | Establishment profile | M02 | P2c | P0 |
| RV-01 | طابور المراجعة | Review queue | M07 | P3 | P0 |
| RV-02 | مساحة المراجعة | Review workspace (ranked list) | M07, M06 | P3 | P0 |
| RV-03 | شواهد المرشح | Candidate evidence drawer | M03, M06 | P3 | P0 |
| RV-04 | إضافة مرشح | Add candidate from pool | M07, M06 | P3 | P0 |
| RV-05 | اعتماد القائمة وإرسالها | Publish shortlist dialog | M07 | P3 | P0 |
| RV-06 | سجل القرارات | Decision history | M07, M12 | P3 | P0 |
| AD-01 | لوحة الإدارة | Admin dashboard | M11 | P4 | P0 |
| AD-02 | المنشآت | Establishments & activation | M02 | P4 | P0 |
| AD-03 | المستخدمون والأدوار | Users & roles | M01 | P4 | P0 |
| AD-04 | إسناد المراجعة | Review assignments and operating-model settings per establishment and job family (doc 19 §6.4) | M07 | P4 | P0 |
| AD-05 | البيانات المرجعية | Reference data & taxonomy | M05 | P4 | P0 |
| AD-06 | إعداد الترجيح | Scoring configuration | M06, A08 | P4 | P0 |
| AD-07 | مراقبة الذكاء الاصطناعي والتكلفة | AI monitoring & cost | A08, A07, M11 | P4 | P0 |
| AD-08 | أغراض الموافقة ونصوصها | Consent purposes & texts | M09 | P4 | P0 |
| AD-09 | طلبات أصحاب البيانات | Data-subject requests | M09 | P4 | P0 |
| AD-10 | سجل التدقيق | Audit log | M12 | P4 | P0 |
| AD-11 | قوالب الإشعارات | Notification templates | M10 | P4 | P1 |
| AD-12 | دليل مسارات التطوير | Pathway catalogue | M05, M13 | P4 | P1 |

Total: 52 screens (8 shared, 13 seeker, 13 employer, 6 reviewer, 12 admin). Clickable prototype (B6) covers the seeker and employer journeys end-to-end plus RV-01–RV-05 (because no shortlist reaches an employer without them).

---

## 1. Shared

### SH-01 · الصفحة التعريفية · Landing
- **Mod** F01 · **User** all (unauthenticated) · **Purpose** state what MAKANNA is (private platform, human-approved explained matching), offer sign-in; no registration.
- **Entry** root URL. **Components** header, short value statement, «تسجيل الدخول» primary button, links to SH-08, footer (privacy, terms, contact). **Data** static (SSR). **Actions** sign in; switch language. **Nav** → SH-02. **Validation** — . **States** static. **Responsive** single column on mobile. No government logos or endorsement wording (RFP §1.3).

### SH-02 · تسجيل الدخول · Sign in
- **Mod** M01 (Keycloak themed) · **User** all · **Purpose** start OTP sign-in.
- **Components** phone field (`dir=ltr`, `inputmode=tel`), "use email instead" link, «إرسال الرمز» button. **Data** phone/email. **Actions** request OTP. **Nav** → SH-03. **Validation** Saudi mobile format normalized to E.164; email format. **States** rate-limit message; unknown number → neutral message («إن كان الرقم مسجلًا فسيصلك رمز») to avoid enumeration. **Responsive** full-width card on mobile.

### SH-03 · رمز التحقق · OTP verification
- **Mod** M01 · **Purpose** verify 6-digit OTP. **Components** OTP input (6 boxes, `autocomplete=one-time-code`), countdown «إعادة الإرسال بعد 60 ثانية», attempts remaining, email fallback link. **Actions** verify, resend (≥ 60 s), switch channel. **Validation** 6 digits; expiry ≤ 5 min; 5 attempts → 15-min lockout with countdown. **Nav** → SH-04 (admin), SK-01 (first-run seeker), role home. **States** expired code; locked.

### SH-04 · التحقق بخطوتين للمشرف · Admin two-factor
- **Mod** M01 · **User** P4 (and reviewers if enabled) · **Purpose** TOTP enrolment (QR + manual key, `dir=ltr`) and verification. **Actions** enrol, verify. **Validation** 6-digit TOTP. **Nav** → AD-01. **States** invalid code; clock-skew hint.

### SH-05 · قبول الدعوة · Accept invitation
- **Mod** M01, M02 · **Purpose** validate invitation; explain the role being granted and the privacy summary; continue to sign-in. **Data** invitation (role, establishment name if employer). **Actions** continue. **States** expired/used/invalid → explanation + contact. **Nav** → SH-02 (pre-filled).

### SH-06 · الإعدادات · Settings
- **Mod** M01, M10 · **Components** language radio, date display (Gregorian / Gregorian + Hijri), notification channel preferences per event type (P1, only for consented channels), sign out of all sessions. **Validation** — . **Nav** back to role home.

### SH-07 · حالات النظام · System states
- Variants: session expired (idle 30/15 min), permission denied, not found (also used for unauthorized record access to avoid disclosure), generic error, maintenance. Each: icon, title, one sentence, one action (sign in / home / retry).

### SH-08 · كيف تعمل المطابقة والخصوصية · How matching works & privacy notice
- **Mod** F01 (content) · **Purpose** published plain-language description of the model, inputs, limits, human review, and privacy notice (TR §31, ض4). **Data** CMS-free static MDX per locale, versioned. **Nav** linked from reasons, consents, footer.

## 2. Seeker

### SK-01 · الموافقات · Consents
- **Mod** M09 · **User** P1 · **Purpose** obtain per-purpose consent before any processing (BR-05).
- **Entry** first sign-in (blocking), later from SK-12. **Components** stepper (1/3), one card per purpose (title, what it allows, what happens without it, "read full text" expandable), toggle per purpose, «متابعة» button. **Data** consent purposes + current text versions. **Actions** grant/decline each; continue. **Validation** none required to continue; the screen explains that matching needs `cv_processing` + `matching`. **States** save error keeps choices. **Responsive** cards stack.

### SK-02 · الرئيسية · Seeker home
- **Purpose** single place to see what needs attention. **Components** profile readiness card (with next action: upload CV / confirm skills), action-needed list (interview to confirm, offer to answer), nominations summary count (`formatArabicPlural`), privacy shortcut. **Data** profile status, open actions. **Actions** go to next action. **States** first-run empty state with two equal paths (upload CV / enter manually). **Responsive** mobile-first, bottom tabs.

### SK-03 · الملف الشخصي · Profile
- **Purpose** manual entry and preferences. **Components** sections: contact (read-only phone, editable email), preferences (cities, contract types), experience list (title, employer name, from–to, description), qualifications (level, field, institution, year), languages (language + level). **Actions** add/edit/remove items; save (autosave drafts). **Validation** dates (from ≤ to; "current" allowed); required: at least one of experience/qualification for matching readiness (soft). **States** autosave indicator. **Responsive** sections as accordions on mobile.

### SK-04 · رفع السيرة الذاتية · CV upload & processing
- **Mod** M03, A01 · **Components** upload component (constraints «PDF أو DOCX، بحد أقصى 5 ميغابايت»), staged progress (رفع → فحص → قراءة → استخلاص), current CV card with replace/delete. **Actions** upload, replace, delete, go to skills. **Validation** type/size client + server; consent present. **States** malware detected; unreadable file (offer manual entry); slow processing (> 60 s: "you can leave, we'll keep working"). **Responsive** native file picker on mobile (camera/scan not in scope).

### SK-05 · مهاراتي · My skills
- **Mod** M03, M05 · **Purpose** review, confirm and edit extracted skills (C2.5). **Components** list grouped by source (from CV / added by you), each skill: name (ar/en per taxonomy), evidence quote «ورد في سيرتك: …», confidence hint (low confidence flagged «تحقق من هذه المهارة»), remove; taxonomy combobox to add; «تأكيد المهارات» primary. **Data** candidate skills with span, confidence, taxonomy version. **Actions** add, remove, confirm. **Validation** duplicates prevented; at least one skill to confirm. **States** extraction still running (skeleton + status); none extracted (empty → add manually). **Responsive** list view.

### SK-06 · ترشيحاتي · My nominations
- **Mod** M08 · **Components** list cards: vacancy title, establishment, status badge, last update, action-needed marker; filter (open/closed). **Data** applications visible to seeker (from *Approved & shared*, OD-18). **Actions** open detail. **States** empty: «لا توجد ترشيحات بعد. سنُعلمك حين يعتمد المختص ترشيحك.» **Responsive** cards.

### SK-07 · تفاصيل الترشيح · Nomination detail
- **Mod** M08, M06 · **Components** vacancy summary (title, establishment, city, contract type), status timeline, reasons (seeker-language, ≥ 3) + disclaimer, skills gap link (P1), contextual action panel (choose slot / respond to offer / confirm joining), withdraw link. **Actions** navigate to SK-08/09/10/11; withdraw (dialog with reason). **Validation** withdrawal reason required. **States** concurrent status change → refresh prompt.

### SK-08 · اختيار موعد المقابلة · Choose interview slot
- **Components** slot list (date Gregorian [+Hijri], time `dir=ltr` range in Asia/Riyadh, mode/location text), note field (optional), «تأكيد الموعد». **Validation** one slot selected; slot still available (409 handling). **Nav** back to SK-07 with success toast «أُكّد موعد المقابلة».

### SK-09 · الرد على العرض · Respond to offer
- **Components** offer summary (as recorded by employer; fields TBD in A1), accept / decline buttons; decline opens reason select. **Validation** decline reason required. **States** offer withdrawn/expired → read-only.

### SK-10 · تأكيد المباشرة · Confirm joining
- **Purpose** seeker confirmation of joining date (if OD-14 enables two-sided confirmation). **Components** expected date, «تأكيد المباشرة» / «لم أباشر» with reason. **Validation** date not in far future (configurable).

### SK-11 · فجوة المهارات · Skills gap & pathway (P1)
- **Mod** M13 · **Components** missing required skills list; per skill ≥ 1 pathway card (title, provider as text, duration, external link icon). **States** no pathway → neutral message. No enrolment actions.

### SK-12 · الخصوصية · Privacy centre
- **Mod** M09 · **Components** consents list (purpose, status, granted date, text version link, withdraw/grant), data requests list (reference no., type, status, due date), «طلب جديد». **Actions** withdraw (dialog explaining effect, ≤ 24 h), re-grant, new request. **States** withdrawal in progress badge.

### SK-13 · طلب بيانات · New data request
- **Components** type radio (اطلاع، تصحيح، حذف، نسخة), details textarea (required for correction), confirmation dialog for deletion explaining consequences. **Validation** type required; details for correction. **Nav** → SK-12 with reference number.

## 3. Employer

### EM-01 · تسجيل المنشأة · Establishment registration
- **Mod** M02 · **User** P2c · **Components** form: name (ar, en optional), commercial registration number (text, `dir=ltr`; not verified — label says so), economic activity (combobox from reference), size band, city, contact person, contact email. «إرسال للتفعيل». **Validation** required fields; CR format (10 digits) as format check only. **Nav** → EM-02.

### EM-02 · بانتظار التفعيل · Pending activation
- Banner «منشأتك بانتظار التفعيل…»; what you can do now (draft vacancies, invite colleagues); link to EM-13 to edit details. If rejected: reason and «تعديل البيانات وإعادة الإرسال».

### EM-03 · لوحة المنشأة · Employer dashboard
- **Mod** M11 · **Components** six indicator tiles for own establishment (definitions popover), filters (period, job family, localization tag), freshness stamp, vacancies needing action list (unconfirmed skills, shortlist received), CSV export. **Data** reporting views (RLS). **States** no data → explanation; stale > 15 min → warning. **Responsive** tiles 2-up on mobile.

### EM-04 · الوظائف · Vacancies
- **Components** data table: title, job family, status badge, readiness badge, shortlisted count, updated; search, filters (status, job family, tag); «وظيفة جديدة». **Actions** open, create, duplicate (`[RECOMMENDED]`), pause/close via row menu. **Responsive** card list.

### EM-05 · بيانات الوظيفة · Vacancy editor
- **Mod** M04 · **Components** stepper (البيانات → التصنيف والمهارات → النشر); fields: title, description (rich text minimal), job family (suggested later), city/location, contract type, years of experience (min/max), qualifications (level, field), languages (+level), required/preferred skills (optional manual); «استخلاص المهارات والتصنيف» button. **Validation** required: title, description (min length), location, contract type, experience. **States** autosave; extraction running/failed (fallback manual). **Nav** → EM-06.

### EM-06 · التصنيف والمهارات · Classification & skills confirmation
- **Mod** M04, M05 · **Purpose** employer confirms the classification card and skills (C3.5–C3.7). **Components** classification card (المهنة: suggested + change; الأسرة المهنية: derived; المستوى: from fields; سياق المنشأة: read-only), localization tag with note/source/date, skills table (skill, importance required/preferred, source: extracted/added, evidence from description), add skill combobox, «تأكيد التصنيف والمهارات». **Validation** occupation selected; ≥ 1 required skill. **States** suggestion unavailable → manual pick. **Nav** → EM-07 (publish).

### EM-07 · تفاصيل الوظيفة · Vacancy detail
- **Mod** M04, M06, M08 · **User** P2, P2b · **Components** header (title, status, actions: نشر/إيقاف/إغلاق/تعديل), readiness indicator; tabs: **نظرة عامة** (summary, classification card read-only, skills), **القائمة المعتمدة** (approved candidates only: name, fit band or score per OD-16, top 3 reasons preview, status; disclaimer), **مسار الترشيح** (applications by status with counts). **Actions** publish (guarded), pause, close (reason), open candidate. **States** before first shortlist: «بانتظار اعتماد المختص للقائمة»; readiness gap explanation. **Responsive** tabs scroll; candidate cards.

### EM-08 · ملف المرشح · Candidate (approved)
- **Mod** M03, M06 · **Components** minimized profile (name, city, experience summary, qualifications, languages, confirmed skills relevant to vacancy), reasons (≥ 3) with evidence chips, version stamp, disclaimer, status timeline, action panel (propose interview / record outcome / issue offer / confirm joining / not selected). **Validation** n/a. **States** candidate withdrew → read-only banner. **Access** 404 if not approved for this vacancy (BR-01).

### EM-09 · المقابلة · Interview scheduling & outcome
- **Components** slot builder (date picker, time range `dir=ltr`, mode in-person/remote text, location/link text), list of proposed slots, outcome recorder («أُجريت المقابلة» / «لم يحضر» / «لم يُختر» with reason). **Validation** ≥ 1 future slot; no overlapping slots for same candidate. **States** awaiting candidate confirmation.

### EM-10 · العرض الوظيفي · Offer
- **Components** offer record form (fields confirmed in A1; e.g., job title, start date, notes; salary optional `[OPEN]`), «إصدار العرض». **Validation** required fields per A1. **States** awaiting response; accepted; declined (reason).

### EM-11 · تأكيد المباشرة · Joining confirmation
- **Components** joining date picker, «تأكيد المباشرة» / «لم يباشر» (reason). Label «بتأكيد المنشأة». **Validation** date ≥ offer acceptance date.

### EM-12 · مستخدمو المنشأة · Establishment users
- **User** P2c · **Components** users table (name, phone/email, status), «دعوة مستخدم», deactivate. **Validation** cannot deactivate last establishment admin.

### EM-13 · ملف المنشأة · Establishment profile
- Edit establishment details (activity, size, city, contacts); status read-only; change of key fields after activation may require re-activation `[OPEN]`.

## 4. Reviewer

### RV-01 · طابور المراجعة · Review queue
- **Mod** M07 · **Components** table: vacancy, establishment, job family, results count, state (جديد / حُدّث بعد إعادة المطابقة / قيد المراجعة / أُرسلت القائمة), SLA due (relative + absolute), assigned to me; filters; search. **Actions** open workspace. **Responsive** desktop-first; tablet supported; mobile read-only list.

### RV-02 · مساحة المراجعة · Review workspace
- **Mod** M07, M06 · **Components** vacancy summary strip (classification, required skills, filters applied with counts), ranked list rows: final rank, composite score, 5 component bars, ≥ 3 reasons, markers (added by reviewer, moved, new since last run), row actions: اعتماد، استبعاد من القائمة، تحريك للأعلى/للأسفل، فتح الشواهد; bulk approve; «إضافة مرشح»; «إعادة المطابقة»; «إرسال القائمة المعتمدة»; version stamp; disclaimer. **Data** match results, overrides, versions. **Actions** decisions open a reason popover (preset codes + note, mandatory). **Validation** reason required; at least one approved candidate to publish. **States** list empty with filter-elimination counts; vacancy closed → read-only; another reviewer active → lock notice. **Keyboard** J/K to move, A approve, R remove (documented). **Responsive** ≥ lg required for editing.

### RV-03 · شواهد المرشح · Candidate evidence drawer
- Drawer (inline-end): matched required/preferred skills with CV spans highlighted, missing required skills, experience relevance details, qualifications/languages fit, filters passed, skills gap (P1), previous decisions on this candidate for this vacancy. Read-only.

### RV-04 · إضافة مرشح · Add candidate from pool
- Drawer: search by skill (taxonomy), job family, city, experience band; results show masked summary + why they were not in the list (e.g., below recall cutoff / failed filter X); select → reason → compute score/reasons → added. **Validation** reason required; consent `matching` present (non-consenting never shown).

### RV-05 · اعتماد القائمة وإرسالها · Publish shortlist dialog
- Summary: N approved (`formatArabicPlural`), M removed with reasons, overrides count; text `review.publish.confirm`; «إرسال القائمة» primary; cancel. Post: toast «أُرسلت القائمة المعتمدة إلى المنشأة.»

### RV-06 · سجل القرارات · Decision history
- Timeline per vacancy (and global "my decisions"): run versions, decisions with reasons, actor, time; filter by action type. Read-only, sourced from M07 and M12.

## 5. Admin

### AD-01 · لوحة الإدارة · Admin dashboard
- **Mod** M11 · **Components** six indicators with filters (establishment, job family, period, localization tag), freshness stamp, CSV export; operations tiles: vacancies without reviewer, review SLA breaches, consent-withdrawal propagation pending, DSRs due in 7 days, cost-cap status, audit chain status. **Nav** tiles deep-link to filtered admin lists.

### AD-02 · المنشآت · Establishments & activation
- Table (name, CR, activity, status, created); detail panel with registration data; actions activate / reject (reason) / suspend (reason); invite establishment. **Validation** reason for reject/suspend.

### AD-03 · المستخدمون والأدوار · Users & roles
- Table (name, contact, role, establishment, status, last sign-in); invite (single, CSV batch for pilot seekers `[RECOMMENDED]`); grant/revoke role (admin role requires confirmation + reason); deactivate; export for quarterly access review (SEC-02).

### AD-04 · إسناد المراجعة · Review assignments
- Matrix: reviewers × (vacancies | job families), load and SLA per reviewer; assign/reassign; unassigned published vacancies highlighted.

### AD-05 · البيانات المرجعية · Reference data & taxonomy
- Tabs: occupations & job families, skills, economic activities, localization decisions (occupation, ratio, threshold, effective date, source, update date, owner), consent purposes link. Import wizard (upload → validate → diff → publish version). **Validation** schema validation of import files; source and date mandatory for localization rows.

### AD-06 · إعداد الترجيح · Scoring configuration
- Current version card; draft editor for five component weights (sum = 1.0, `dir=ltr` numbers), readiness thresholds (N, k), display caps; «تشغيل التقييم» (harness on dev set) → report (P@5, NDCG@10, by language/job family); publish with approver recorded; version history. Rollback `[PROPOSED]` (OD-12).

### AD-07 · مراقبة الذكاء الاصطناعي والتكلفة · AI monitoring & cost
- Charts/tables: override rate by job family and period, extraction confidence distribution, score drift, masking check pass rate, match latency p95, cost per match and monthly spend vs caps (80 % alert, 100 % stop), model/prompt versions in production. Alerts list.

### AD-08 · أغراض الموافقة ونصوصها · Consent purposes & texts
- Purposes list; versioned bilingual texts; publish new version (requires reason; existing consents keep their version; re-consent campaign `[OPEN]`).

### AD-09 · طلبات أصحاب البيانات · Data-subject requests
- Queue by due date; detail: requester, type, history; actions: export copy, apply correction (link to record), run deletion (per-store progress), close with outcome/refusal reason.

### AD-10 · سجل التدقيق · Audit log
- Filterable table (time, actor, role, action, entity, establishment); event detail drawer (before/after JSON diff, reason, versions, hash); «التحقق من سلامة السجل» (chain verification result); export. No edit/delete controls exist.

### AD-11 · قوالب الإشعارات · Notification templates (P1)
- Template list by event × channel × language; editor with variables and ICU plural preview; publish version; test send to admin's own contact.

### AD-12 · دليل مسارات التطوير · Pathway catalogue (P1)
- Approved pathways (title ar/en, provider as text, duration, URL, mapped skills, status); add/edit/retire. **Validation** ≥ 1 mapped skill; URL format.

---

## 6. Screen ↔ journey ↔ requirement cross-check

| Journey | Screens |
|---|---|
| J-SK-1 | SH-05, SH-02, SH-03, SK-01, SK-02, SK-03, SK-04, SK-05 |
| J-SK-2 | SK-06, SK-07, SK-08, SK-09, SK-10 |
| J-SK-3 | SK-05 |
| J-SK-4 | SK-12, SK-13 |
| J-SK-5 | SK-07, SK-11 |
| J-EM-1 | SH-05, SH-02, SH-03, EM-01, EM-02, AD-02 |
| J-EM-2 | EM-04, EM-05, EM-06, EM-07 |
| J-EM-3 | EM-07, EM-08, EM-09, EM-10, EM-11 |
| J-EM-4 | EM-03 |
| J-EM-5 | EM-12 |
| J-RV-1 | RV-01, RV-02, RV-03, RV-05 |
| J-RV-2 | RV-02, RV-04 |
| J-RV-3 | RV-02, RV-06 |
| J-AD-1 | AD-02, AD-03, SH-04 |
| J-AD-2 | AD-04 |
| J-AD-3 | AD-09 |
| J-AD-4 | AD-10 |
| J-AD-5 | AD-01, AD-07 |
| J-AD-6 | AD-05, AD-12 |
| J-AD-7 | AD-06, AD-11 |

Every screen appears in at least one journey except SH-01, SH-06, SH-07, SH-08 and EM-13 (supporting screens).

## 7. Screens considered and not included

| Screen (from older inventories) | Decision | Source |
|---|---|---|
| Explore opportunities / apply to job (seeker) | Not built; feature flag (OD-10) | TR §158.3, CF-08 |
| Candidate comparison (employer) | Not in RFP; `[PROPOSED]` later | TR §159 |
| Account-type chooser / role switcher | Not built: roles are granted | TR §158.8 |
| In-app notification centre | `[PROPOSED]`; RFP C9 is SMS/email | TR §159 |
| Objection/appeal | `[PROPOSED]` (OD-11) | TR §31 |
| Localization opportunities dashboard; knowledge-transfer plan; learning plan & progress | Extensions after MVP | TR §33 |
| Loyalty rewards; skill tokens; financial admin; contracts; regulatory supervision; "agents" hub; driver track; blockchain | Never | TR §33, §79 |
| Post-joining follow-up (90 d / 6 / 12 / 24 m) | First release after acceptance | TR §25 |
