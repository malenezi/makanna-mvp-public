# 09 · Information Architecture

Status: Draft v0.1. Principle (TR §158.4): *show users only what they are authorized to use, keep a stable way back, one goal and one primary action per screen.*

## 1. Structure overview

One web application, five areas. Each signed-in user lands in exactly one experience determined by role; there is no role switcher (TR §158.8: roles are granted, not chosen).

```mermaid
flowchart TB
    root["makanna (ar default · /en)"]
    root --> pub["(public)<br/>landing · privacy notice · how matching works"]
    root --> auth["(auth)<br/>sign-in · OTP · TOTP · invitation"]
    root --> sk["(seeker) /seeker"]
    root --> em["(employer) /employer"]
    root --> rv["(reviewer) /review"]
    root --> ad["(admin) admin host"]

    sk --> sk1["الرئيسية Home"]
    sk --> sk2["ملفي My profile<br/>(profile · CV · skills)"]
    sk --> sk3["ترشيحاتي My nominations<br/>(list → detail → interview/offer/joining)"]
    sk --> sk4["الخصوصية Privacy<br/>(consents · data requests)"]

    em --> em1["لوحة المنشأة Dashboard"]
    em --> em2["الوظائف Vacancies<br/>(list → editor → classification → detail: overview · shortlist · pipeline)"]
    em --> em3["المنشأة Establishment<br/>(profile · users)"]

    rv --> rv1["طابور المراجعة Review queue"]
    rv --> rv2["سجل القرارات Decision history"]

    ad --> ad1["لوحة الإدارة Dashboard"]
    ad --> ad2["المنشآت والمستخدمون<br/>(establishments · users · review assignments)"]
    ad --> ad3["المطابقة والبيانات المرجعية<br/>(reference data · scoring · AI monitoring · pathways)"]
    ad --> ad4["الخصوصية والتدقيق<br/>(consent purposes · data requests · audit log)"]
    ad --> ad5["الإشعارات Templates (P1)"]
```

## 2. Navigation per experience

Navigation pattern: on desktop a **side navigation on the inline-start edge** (right in Arabic, left in English); on mobile a **bottom tab bar** for seekers (≤ 4 items) and a collapsible drawer for other roles. Header: logo (start), page title, language switch, account menu (end).

### 2.1 Seeker (mobile-first, 4 tabs)

| Tab (ar / en) | Route | Screens | Badge |
|---|---|---|---|
| الرئيسية / Home | `/seeker` | SK-02 | — |
| ملفي / My profile | `/seeker/profile` · `/cv` · `/skills` | SK-03, SK-04, SK-05 | profile incomplete dot |
| ترشيحاتي / My nominations | `/seeker/nominations` · `/[id]` · `/[id]/interview` · `/[id]/offer` · `/[id]/joining` · `/[id]/gap` | SK-06–SK-11 | action needed count |
| الخصوصية / Privacy | `/seeker/privacy` · `/requests/new` | SK-12, SK-13 | — |

First-run: SK-01 consents is shown before any tab is usable.

### 2.2 Employer

| Item | Route | Screens |
|---|---|---|
| لوحة المنشأة / Dashboard | `/employer` | EM-03 |
| الوظائف / Vacancies | `/employer/vacancies` · `/new` · `/[id]/edit` · `/[id]/classification` · `/[id]` (tabs: نظرة عامة، القائمة المعتمدة، مسار الترشيح) · `/[id]/candidates/[appId]` · `/[id]/candidates/[appId]/interview|offer|joining` | EM-04–EM-11 |
| المنشأة / Establishment | `/employer/establishment` · `/users` | EM-13, EM-12 (users only for establishment admin) |

Pending activation: EM-02 replaces dashboard content; Vacancies is available for drafts only.

### 2.3 Reviewer

| Item | Route | Screens |
|---|---|---|
| طابور المراجعة / Review queue | `/review` · `/review/[vacancyId]` (workspace with evidence drawer and add-candidate panel) | RV-01–RV-05 |
| سجل القرارات / Decision history | `/review/history` · `/review/[vacancyId]/history` | RV-06 |

### 2.4 Admin (separate host)

| Group | Items | Screens |
|---|---|---|
| لوحة الإدارة | Dashboard | AD-01 |
| المنشآت والمستخدمون | Establishments · Users & roles · Review assignments | AD-02, AD-03, AD-04 |
| المطابقة والمرجع | Reference data · Scoring configuration · AI monitoring · Pathway catalogue (P1) | AD-05, AD-06, AD-07, AD-12 |
| الخصوصية والتدقيق | Consent purposes · Data requests · Audit log | AD-08, AD-09, AD-10 |
| الإشعارات (P1) | Notification templates | AD-11 |

## 3. Page hierarchy and screen relationships

```mermaid
flowchart LR
    subgraph Seeker
        SK02["SK-02 Home"] --> SK05["SK-05 Skills"]
        SK02 --> SK06["SK-06 Nominations"]
        SK04["SK-04 CV upload"] --> SK05
        SK03["SK-03 Profile"] --> SK05
        SK06 --> SK07["SK-07 Nomination detail"]
        SK07 --> SK08["SK-08 Interview"]
        SK07 --> SK09["SK-09 Offer"]
        SK07 --> SK10["SK-10 Joining"]
        SK07 --> SK11["SK-11 Gap (P1)"]
        SK12["SK-12 Privacy"] --> SK13["SK-13 Request"]
    end
    subgraph Employer
        EM03["EM-03 Dashboard"] --> EM04["EM-04 Vacancies"]
        EM04 --> EM05["EM-05 Editor"] --> EM06["EM-06 Classification & skills"] --> EM07["EM-07 Vacancy detail"]
        EM07 --> EM08["EM-08 Candidate"]
        EM08 --> EM09["EM-09 Interview"]
        EM08 --> EM10["EM-10 Offer"]
        EM08 --> EM11["EM-11 Joining"]
    end
    subgraph Reviewer
        RV01["RV-01 Queue"] --> RV02["RV-02 Workspace"]
        RV02 --> RV03["RV-03 Evidence drawer"]
        RV02 --> RV04["RV-04 Add candidate"]
        RV02 --> RV05["RV-05 Publish dialog"]
        RV02 --> RV06["RV-06 History"]
    end
    RV05 -. "shortlist.published" .-> EM07
    EM09 -. "slots proposed" .-> SK08
    EM10 -. "offer issued" .-> SK09
```

Maximum depth: 3 levels below a navigation item (e.g. Vacancies → Vacancy → Candidate → Offer). Every level has a breadcrumb on desktop and a back affordance on mobile (back arrow mirrors in RTL).

## 4. Global actions

| Action | Where | Notes |
|---|---|---|
| Language switch (العربية / English) | Header, all areas | Navigates to the other locale route (SSR sets `dir`); English for seeker/employer is P1, admin/reviewer English optional |
| Account menu | Header end | Name, role label, settings (SH-06), sign out |
| Settings | SH-06 | Language, date display (Gregorian / Hijri option, N12), notification preferences (P1) |
| Help / how matching works | Footer + contextual links next to reasons | Links to SH-08 model description page |
| Sign out | Account menu | Ends IdP session |

No global "create" button: creation is contextual (new vacancy only in Vacancies).

## 5. Search and filtering

| Screen | Search | Filters | Sort |
|---|---|---|---|
| EM-04 Vacancies | title | status, job family, localization tag | updated, published date |
| EM-07 pipeline tab | candidate name (approved only) | status | status order, updated |
| RV-01 Queue | vacancy title, establishment | establishment, job family, status (new/updated/in progress), SLA | SLA due (default) |
| RV-04 Add candidate | skill (taxonomy autocomplete), free text over masked summary | job family, location, experience band | relevance |
| AD-02 Establishments | name, CR | status, activity | created |
| AD-03 Users | name, phone/email (exact) | role, establishment, status | — |
| AD-05 Reference | term (ar/en) | type, version | — |
| AD-09 DSRs | reference no. | type, status, due | due date |
| AD-10 Audit | entity id | actor, role, action, entity type, establishment, period | time |
| AD-01 / EM-03 Indicators | — | establishment (admin), job family, period, localization tag | — |

Filter UI: chips row under page title; applied filters reflected in URL query for shareable views (no PII in URLs).

## 6. Contextual navigation

- From a reason that cites a skill → opens evidence drawer at that skill's CV span (RV-03 / EM-08 section).
- From readiness badge on EM-07 → explanation popover with the rule and counts.
- From a notification (P1) → deep link to the exact screen and record (SK-08, SK-09, EM-07, RV-02).
- From AD-01 alert tiles → filtered list (e.g. vacancies without reviewer → AD-04 filtered).
- From audit event → entity screen (read-only) where the admin has access.

## 7. Role-to-area access matrix

| Area / screen group | Seeker | Employer | Reviewer | Admin |
|---|---|---|---|---|
| (public), (auth) | ✓ | ✓ | ✓ | ✓ |
| /seeker | own | — | — | — |
| /employer | — | own establishment | — | read-only support view `[OPEN]` |
| /review | — | — | assigned | — |
| admin host | — | — | — | ✓ (TOTP) |

Admin read-only access to employer views for support is not specified by the RFP; default is **no** (admin uses admin screens only) until decided.
