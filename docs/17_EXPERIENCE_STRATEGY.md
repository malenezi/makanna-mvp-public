# 17 · Experience Strategy and End-to-End Service Design

Status: Phase 2 draft v0.1, 10 Dec 2026. Builds on docs 07 (personas), 08 (journeys), 09 (IA), 10 (design system), 11 (screens). Strategic inputs from doc 15. Provisional assumptions are marked `⟨OD-xx⟩` (doc 16).

## 1. The experience in one sentence

> **مكنا يحوّل الوظيفة من إعلان إلى ملف: تصنيفٌ، فمطابقةٌ مفسَّرة، فقرارٌ موثَّق، فنتيجةٌ مؤكَّدة؛ والقرار يبقى لصاحبه.**
> MAKANNA turns a vacancy from an advertisement into a file: classified, matched with explanations, decided on the record, confirmed by outcome. The decision stays with the people who own it.

Every screen should help one of four people move one step along that sentence, and should show them *why* the step is trustworthy.

## 2. Experience principles

| # | Principle | What it means in practice | Test |
|---|---|---|---|
| EP-1 | **The human decides, the system explains** | AI output is always framed as a suggestion with reasons. Decision buttons belong to people; no screen says "the system selected" | No string with "اختار النظام" or "قرار الذكاء الاصطناعي". Every list shows who approved it |
| EP-2 | **Show the reason next to the result** | Every score, category, flag or status has an adjacent "why" (two to four plain reasons) and a source (evidence snippet, rule, or person) | Any result without a visible reason fails review |
| EP-3 | **One next step** | Each home screen leads with the single most useful next action for that role, then the rest | Home screens have exactly one primary button above the fold |
| EP-4 | **Progress, not paperwork** | Long forms are split into short steps with saved progress; AI pre-fills, people confirm | No form step with more than 7 required fields |
| EP-5 | **Nothing hidden silently** | Filters, thresholds and exclusions are visible and reversible (BR-07). Below-threshold candidates are collapsed, not removed | Reviewer can always see "N below threshold" |
| EP-6 | **Honest outcomes** | Labels follow the outcome ladder; no "employed" before confirmed joining; numbers carry their source («بتأكيد المنشأة») | Dashboard copy audit |
| EP-7 | **Private by default, explicit by consent** | Seekers see what is shared, with whom, and why, before it happens. Masked identity until need-to-know ⟨OD-19⟩ | Every share is preceded by a consent the seeker can see in SK-12 |
| EP-8 | **Arabic first, not translated** | Arabic copy is written first, in native grammar; layouts are designed in RTL then checked in LTR. English is equally complete, not a fallback | Every screen is reviewed in both directions before sign-off |
| EP-9 | **Calm and official, not bureaucratic** | Plain language, generous spacing, no jargon, no exclamation marks, no gamification. Serious without being cold | Tone review against doc 10 microcopy rules |
| EP-10 | **Configurable without redesign** | Operating model, reviewer placement, display cap, taxonomy and AI provider are settings; the UI reads them, never hard-codes them (doc 19, §8 below) | Changing a setting changes copy and permissions, not layout |

## 3. How each person enters the platform

Entry is **invitation-only** in the MVP (doc 15 S-08; OD-10 off). There is no public registration and no vacancy browsing. The landing page explains, the invitation admits.

| Person | Arrives from | First screen | What they must understand in the first minute | First success |
|---|---|---|---|---|
| Establishment delegate (المفوَّض) | Pilot onboarding conversation; admin sends an invitation | SH-05 invitation → EM-01 registration | What the platform gives them per vacancy, and that the decision stays theirs | Activation confirmed (EM-02 → EM-03) |
| HR officer | Invitation from the delegate | SH-05 → EM-03 | Which vacancies are theirs; what an approved list is | First vacancy classified (EM-06) |
| Job seeker | Invitation SMS from the platform or from an establishment ⟨OD-21⟩ | SH-05 → SK-01 consents | Who invited them, what happens with their data, why there is no "apply" button | Skill profile confirmed (SK-05) |
| Reviewer (specialist) | Admin assigns the reviewer permission | SH-02 → RV-01 | Their job families, their queue, the service level | First shortlist approved (RV-05) |
| Admin | Provisioned account with TOTP | SH-04 → AD-01 | System health, pending activations, queues | Establishment activated (AD-02) |

### 3.1 The landing page (SH-01)

Purpose: explain, not convert. Sections, top to bottom:
1. **Value line** (the sentence in §1) with two links: «للمنشآت» and «للباحثين عن عمل», each scrolling to its section. One button: «تسجيل الدخول».
2. **How it works**, four steps with icons: تصنيف الوظيفة ← مطابقة مفسَّرة ← اعتماد بشري ← نتيجة مؤكدة.
3. **For establishments**: what you get per vacancy (classification card, readiness indicator, approved explained list, decision record). What you do not get: no promise of hiring, no quota certificate, no regulatory status (doc 15 S-04).
4. **For job seekers**: free, skills-based, you see every share, you can withdraw consent.
5. **Trust**: human review, no automatic rejection, data stays in the Kingdom, how matching works (link to SH-08).
6. **Footer**: «منصة سعودية خاصة. لا تمثّل جهة حكومية.» Contact for establishments wishing to join the pilot.

No vacancy counts, no testimonials, no national statistics, no partner logos.

### 3.2 Invitation acceptance (SH-05)

The invitation page names **who invited** the person ("دعتك منشأة {اسم} للانضمام" or "دعتك منصة مكنا") and **why** (a vacancy family, or the pilot). It explains the next three steps before asking for anything. Phone verification by OTP follows (SH-03).

## 4. End-to-end service blueprint

The blueprint follows one vacancy from creation to confirmed joining, across the four roles. Front stage = what people see; back stage = what the system does.

```mermaid
flowchart TB
  subgraph EMP[Establishment]
    E1[Create vacancy] --> E2[Confirm classification and skills]
    E2 --> E3[Publish to review]
    E7[Open approved list] --> E8[Schedule interview]
    E8 --> E9[Record interview outcome]
    E9 --> E10[Issue offer]
    E11[Record joining] --> E12[See confirmed outcome]
  end
  subgraph SYS[System, back stage]
    S1[Classify occupation, extract skills, readiness indicator]
    S2[Match pool, score five components, write explanations]
    S3[Notify, log every decision]
  end
  subgraph REV[Reviewer]
    R1[Open ranked list] --> R2[Read evidence and reasons]
    R2 --> R3[Approve, reorder, exclude with reason, add candidate]
    R3 --> R4[Publish shortlist]
  end
  subgraph SEEK[Job seeker]
    K1[Accept invitation and consents] --> K2[Upload CV, confirm skills]
    K5[See shared nomination] --> K6[Pick interview slot]
    K7[Respond to offer] --> K8[Confirm joining]
  end
  E1 --> S1 --> E2
  K2 --> S2
  E3 --> S2 --> R1
  R4 --> S3 --> E7
  S3 --> K5
  E8 --> K6
  E10 --> K7
  K7 --> E11
  E11 --> K8
```

### 4.1 Moments that matter

| # | Moment | Role | Risk if done badly | Design response |
|---|---|---|---|---|
| M1 | First explanation of value | Delegate | Sees "another job board" | Landing and onboarding lead with the Vacancy File, not matching |
| M2 | Consent | Seeker | Distrust, drop-off | Short, layered consents (one line + "details"); each purpose separate; no pre-ticked boxes; skip-able non-essential purposes |
| M3 | CV extraction review | Seeker | Feels misread by a machine | Show extracted skills with the CV sentence they came from; editing is one tap; nothing is final until the seeker confirms |
| M4 | Classification confirmation | HR officer | Black box, wrong occupation | Top three occupation suggestions with confidence category and reason; manual search always available; readiness indicator explains what is missing |
| M5 | Ranked list review | Reviewer | Rubber-stamping, or slow review | Evidence side panel, preset reasons, keyboard shortcuts, clear threshold line, SLA timer |
| M6 | Receiving the shortlist | HR officer | Distrust of the ranking | Every candidate card shows fit category, top reasons, and "approved by a specialist on {date}"; the reviewer's note is visible |
| M7 | Seeing a nomination | Seeker | False hope, or confusion | Copy says "رُشّحتَ لوظيفة" not "قُبلت"; next step and who acts next are explicit |
| M8 | Joining confirmation | Both | Unverified outcome claims | Employer records with date; seeker confirms or disputes ⟨OD-14⟩; dispute goes to a specialist |
| M9 | Reading indicators | Delegate, admin | Misleading numbers | Every tile has a definition popover and source; small numbers flagged ("عينة صغيرة") |

## 5. Role narratives

### 5.1 Establishment: "bring your real vacancies; get a file per vacancy; the decision stays yours"

**Home (EM-03).** Leads with the next action ("وظيفتان بانتظار تأكيد التصنيف", "قائمة معتمدة جديدة لوظيفة {عنوان}"). Below: vacancies by stage (draft, in review, shortlist ready, interviewing, offer, closed), then indicators.

**Vacancy File (EM-07)**, the central object (doc 15 S-01). One page per vacancy with a horizontal stage track and five tabs:
1. **Summary**: title, family, city, status, service-level expectation ⟨OD-23⟩.
2. **Classification**: confirmed occupation, required and preferred skills, readiness indicator, localization tag («معلومة إرشادية، لا مشورة نظامية»).
3. **Shortlist**: approved candidates (up to cap ⟨OD-02⟩), each with fit category ⟨OD-16⟩, reasons, reviewer note. Opening one goes to EM-08.
4. **Pipeline**: candidates by status with the next action per candidate.
5. **Decision record**: every decision on this vacancy, who made it, when, why. Exportable.

**Creating a vacancy (EM-05 → EM-06)** is a three-step flow: details → classification and skills (AI pre-filled, human confirms) → review and publish. Publishing sends the vacancy to review; the employer sees "قيد المراجعة لدى المختص" and the expected time ⟨OD-23⟩.

### 5.2 Job seeker: "a free skills profile; you see every share; you are told the next step"

**First use (J-SK-1):** invitation → OTP → consents → upload CV (or fill manually) → review extracted skills → profile ready. Target under 10 minutes. Progress saved at each step.

**Why there is no "apply" button.** A one-screen explainer in onboarding and on an empty SK-06: "لا تبحث عن الإعلانات: نطابق مهاراتك مع وظائف حقيقية، ويراجع مختصٌّ كل ترشيح قبل أن يصل إلى المنشأة." (doc 15 S-10).

**Home (SK-02):** next step first (complete profile / respond to interview / respond to offer / confirm joining), then nominations, then profile strength and skills gap (P1).

**Nomination detail (SK-07):** vacancy summary, establishment name, why you were matched (plain reasons, no score), current status, who acts next, and the timeline. The seeker never sees rejections from review; a nomination that was not approved simply never appears ⟨OD-18⟩.

### 5.3 Reviewer: "documented judgment, fast"

**Queue (RV-01):** grouped by job family (doc 15 S-09), sorted by SLA time remaining. Each row: vacancy, establishment, family, candidates above threshold, time remaining.

**Review workspace (RV-02):** two panes. Ranked list (start pane), evidence (end pane). For each candidate: fit category and score, five component bars, reasons, evidence snippets from CV, flags. Actions: approve, move up/down, exclude (reason required, preset list plus free text), add from pool (RV-04). The threshold line is visible; below-threshold candidates are collapsed with a count (EP-5). Keyboard: J/K to move, A approve, X exclude, E evidence.

**Publish (RV-05):** summary of the final list, diff against the system ranking (overrides highlighted), mandatory confirmation. After publishing, the reviewer sees what the employer will see.

**Who the reviewer is** depends on configuration (doc 19). Under the platform-specialist model the queue spans establishments; under the establishment model it is limited to the reviewer's own establishment, and the header says so.

### 5.4 Admin: "keep the system healthy, fair and accountable"

**Home (AD-01):** pending activations, queues past SLA, AI service health and cost against cap, open data-subject requests, recent configuration changes. Each tile links to its screen.

Admin actions that change behaviour (scoring config, consent texts, notification templates, reviewer assignment, operating-model settings) show a **change summary** and require a reason; all are audited.

## 6. Interpreting results: the explanation system

Results are explained in three layers, consistently across roles:

| Layer | Content | Seeker | Employer | Reviewer | Admin |
|---|---|---|---|---|---|
| L1 Headline | Fit category (عالٍ / جيد / متوسط) or status | — (no category) | ✓ | ✓ + score | ✓ + score |
| L2 Reasons | 2–4 plain-language reasons from templates (matched skills, missing skills, experience, location) | ✓ (positive reasons and gaps) | ✓ | ✓ | ✓ |
| L3 Evidence | Component bars, CV snippets, rule references, configuration version | — | Bars only | ✓ full | ✓ full |

Rules:
- Reasons are generated from templates first (AI-xx); free-text model output never appears without template framing.
- Missing skills are phrased as gaps, not failures: "مهارة مطلوبة لم تظهر في السيرة: {مهارة}".
- A category always has a definition popover: "عالٍ: تطابق معظم المهارات الأساسية والخبرة المطلوبة".
- "Why not higher?" is answered by the missing items, never by comparison with another named candidate.
- Everything shown links to the configuration version that produced it (admin and reviewer only).

## 7. Collaboration and decisions

| Collaboration | Between | Mechanism | Screens |
|---|---|---|---|
| Classification hand-off | HR officer ↔ reviewer | Reviewer can flag "classification doubtful" with a note; employer sees the flag on the Vacancy File and can re-confirm | EM-07, RV-02 |
| Shortlist hand-off | Reviewer → employer | Published list with reviewer note per candidate and for the list | RV-05, EM-07 |
| Interview scheduling | Employer ↔ seeker | Employer offers slots; seeker picks one or asks for others; both see the confirmed slot | EM-09, SK-08 |
| Offer | Employer ↔ seeker | Offer recorded (not a contract); seeker accepts or declines with an optional reason | EM-10, SK-09 |
| Joining | Employer ↔ seeker ↔ reviewer | Employer records; seeker confirms; dispute goes to reviewer ⟨OD-14, OD-24⟩ | EM-11, SK-10, RV-01 |
| Internal establishment work | Delegate ↔ HR officers | Assign vacancies to HR officers; delegate sees all | EM-04, EM-12 |
| Decision record | All, read-only by role | Every decision with actor, time and reason, visible to those with need-to-know | EM-07 tab, RV-06, AD-10 |

There is **no free-form chat** in the MVP. Notes are attached to a decision, which keeps the record clean and auditable.

## 8. Configurability and neutrality in the experience

| Variable | Read by the UI from | Where it shows | Neutrality rule |
|---|---|---|---|
| Operating model (A/B/C) | Tenant settings (doc 19) | Reviewer permission, queue scope, employer review actions, seeker consent text | Copy describes the role ("المختص"), never the contractual arrangement |
| Reviewer placement per family | Assignment table (AD-04) | RV-01 scope, EM-07 "reviewed by" line | "Approved by a specialist" plus specialist display name and affiliation (platform or establishment) |
| Display cap | Config | EM-07 shortlist | "حتى {n} مرشحين" never "أفضل 4" |
| Fit display | Config ⟨OD-16⟩ | Shortlist, profile | Categories by default |
| AI provider and model | AI service config | Admin only: internal model ID, version, cost | **No provider or model name in any non-admin UI**; explanations say "مطابقة آلية يراجعها مختص" |
| Skills taxonomy | Reference data version | Skill chips; admin and reviewer see "taxonomy version" | No taxonomy brand in seeker or employer UI; skill labels are platform-owned strings mapped to taxonomy codes |
| Retention periods | Config ⟨OD-08⟩ | Consents, SK-12 | Values are variables in copy |
| SLA | Config ⟨OD-23⟩ | Employer expectation, reviewer timer | Shown only if set |
| Pilot guidance | Config | Employer home onboarding contact card | Removable |

## 9. First-use, empty and edge states

Every list screen has four designed states: **first use** (explains what will appear and the next action), **empty after use** (nothing pending), **loading** (skeletons), **error** («تعذّر تحميل …» with retry). Key first-use states:

| Screen | First-use message (Arabic) | Action |
|---|---|---|
| EM-03 | ابدأ بإضافة وظيفة حقيقية لديك، وسنصنّفها ونقترح مهاراتها. | إضافة وظيفة |
| EM-07 shortlist tab before publication | القائمة قيد المراجعة لدى المختص. نُعلمك فور اعتمادها. | — |
| SK-06 | لا ترشيحات بعد. نُعلمك برسالة نصية عند ترشيحك لوظيفة يراجعها مختص. | تحسين ملفي |
| RV-01 | لا قوائم بانتظارك. تظهر هنا الوظائف المسندة إليك. | — |
| AD-02 | لا منشآت بانتظار التفعيل. | دعوة منشأة |

Edge states designed: vacancy closed while candidates are in pipeline; seeker withdraws consent mid-pipeline (candidate card becomes "انسحب المرشح" with no personal data); reviewer reassigned mid-review (draft decisions preserved); establishment deactivated; re-matching after skill edits (overrides preserved, change badge).

## 10. Change management built into onboarding

Each role gets one short "how this works differently" screen on first use (doc 15 S-10):

| Role | From | To | Screen copy anchor |
|---|---|---|---|
| Employer | Reading CVs and screening manually | Confirming classification, reading an approved explained list | «لن تقرأ عشرات السير. ستراجع قائمةً قصيرة معتمدة، لكل مرشح فيها أسبابه.» |
| Reviewer | Personal judgment | Documented judgment | «كل قرار تتخذه يُحفظ مع سببه. السبب يحمي قرارك.» |
| Seeker | Applying to ads | A skill profile with consents | «لا تتقدم لإعلانات. أكمل ملف مهاراتك، ويصلك الترشيح المناسب.» |

## 11. Accessibility and bilingual quality bar

- WCAG 2.1 AA (RFP N11): contrast tokens in doc 10/20, focus visible, all actions keyboard reachable, screen-reader labels in both languages.
- Arabic and English layouts reviewed side by side for every screen; numerals, dates, phone numbers and IDs isolated with `<bdi>`.
- Copy follows the Arabic UI rules (doc 10 §6): masdar on buttons, imperative in hints, internal passive, «تعذّر» for errors, full plural handling.
- Touch targets 44×44 px minimum; seeker flows designed mobile-first (most seekers arrive by SMS on a phone).

## 12. Experience measures for the pilot

| Measure | Target (proposed) | Source |
|---|---|---|
| Seeker onboarding completion (invitation → confirmed profile) | ≥ 70% | Funnel events |
| Median seeker onboarding time | ≤ 10 min | Events |
| Employer vacancy creation time (start → published) | ≤ 8 min | Events |
| Reviewer time per shortlist | Baseline in week 1, then track | Events |
| Classification accepted without manual search | Report only | Events |
| Trust question after first shortlist ("أفهم لماذا رُشّح كل مرشح") | ≥ 4/5 | In-app one-question survey |
| Task success in moderated usability tests (5 per role, Arabic) | ≥ 80% on core tasks | Usability study |

These are proposals for the pilot evaluation plan, not contractual acceptance criteria.
