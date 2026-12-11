# 10 · Design System (نظام التصميم)

Status: v0.2, 10 Dec 2026. **Visual Direction A (logo-derived) approved by Prof. Mamdouh on 10 Dec 2026** as the primary direction for the whole application (doc 20). The palette and typeface below are the approved working values; remaining items are the logo variants L-1…L-7 and confirmation of exact gradient stops from the master file (doc 20 §7). If the Client's formal brand sign-off (قر-27) changes anything, only token values change. Arabic standards come from the `arabic-ui` skill (cited as AUI). Implementation: `packages/ui` (ADR-019).

## 1. Design direction

**Character:** institutional, calm, precise, trustworthy. A premium Saudi digital service, not a startup dashboard.

| Do | Don't |
|---|---|
| Generous whitespace, strong typographic hierarchy (title → description → action, TR §160.3) | Decorative gradients, glassmorphism, illustration-heavy screens |
| Navy as the anchor, azure for action, teal as a sparing accent | Rainbow charts, arbitrary KPI tiles |
| Evidence and reasons as first-class content | Scores without explanation |
| One primary action per screen | Multiple competing primary buttons |
| Status colours used only for status | Brand green used for "success" (TR §160.1) |

The logo's gradient (deep blue → azure → teal) is used **only** in three places: the logo itself, the progress fill of the stage track (vacancy file, nomination timeline), and one accent band on the landing page. Everything else stays flat. Brand character: professional, restrained, institutionally credible.

### 1.1 Brand rules for Direction A (approved)

| Rule | Detail |
|---|---|
| Colour roles | Navy = identity and headings; azure-700 = every primary action and link; teal-700 = positive evidence (matched skills); status colours only for status |
| Restraint | One accent colour per screen region; no decorative illustrations on task screens; no stock photography |
| Surfaces | White cards on cool canvas `#F6F7F9`; 1 px borders; shadows only on overlays |
| Never | Gold, state green, emblems, maps or national symbols; emoji; gradient fills on buttons or cards |
| Bilingual | Same tokens and components in both directions; only direction, line height and copy change (§9) |

## 2. Logo usage

- Source: supplied `Logo.png` (269×71 px raster). A vector master (SVG/PDF) and a reversed (light-on-dark) version must be requested from the Client before production (OD-09). Do not redraw, recolour, stretch, or add «منظومة وطنية» to it (TR §160.6).
- Lockup: Arabic wordmark «مكنّا» + Latin MAKANNA + mark, as supplied. Clear space = height of the Latin "M" on all sides. Minimum width 120 px on screen.
- Backgrounds: white or `--color-canvas` only. On navy surfaces place the logo inside a white container until a reversed version exists.
- Placement: inline-start of the header (right in Arabic, left in English) — the logo itself is not mirrored.
- Name in copy: «مَكَنّا» in headings and first mention, «مكنا» in body, MAKANNA in Latin (TR §161).

## 3. Colour

### 3.1 Brand palette (sampled from the supplied logo)

| Token | Hex | Source | Use |
|---|---|---|---|
| `brand-navy-800` | `#0B305E` | Logo wordmark | Primary brand colour: headings, header, primary nav selected state, dark surfaces. 13.1:1 on white |
| `brand-blue-900` | `#043D78` | Logo mark (start) | Pressed/active states, focus ring outer |
| `brand-azure-500` | `#0880C0` | Logo mark (middle) | Illustrative accents, charts; **not** for text on white (4.3:1) |
| `brand-azure-700` | `#0A6FA8` | Derived (azure darkened for AA) | **Primary action** (buttons, links). White text on it 5.45:1 |
| `brand-teal-400` | `#14B1B9` | Logo mark (end) | Accent: progress, highlights, selected chips border; decorative only on white (2.6:1) |
| `brand-teal-700` | `#0E7C83` | Derived | Teal text/icons on white (4.97:1) |

TR palette (`#0D2743`, `#105B96`, `#18AEAD`, `#0F705F`, `#C29D55`, `#F8F7F3`) was taken from a presentation slide, not from the logo (TR §160.1 warning). It is kept as a reference; gold and brand green are **not** used in the product UI unless OD-09 decides otherwise (CF-09).

### 3.2 Neutrals (cool, navy-tinted)

| Token | Hex | Use |
|---|---|---|
| `neutral-0` | `#FFFFFF` | Surfaces (cards, tables, dialogs) |
| `neutral-25` / `canvas` | `#F6F7F9` | App background |
| `neutral-50` | `#EEF1F5` | Subtle fills, table header, skeletons |
| `neutral-100` | `#E1E6ED` | Borders (default) |
| `neutral-300` | `#B7C1CE` | Disabled borders, dividers on canvas |
| `neutral-500` | `#667085` | Secondary text (4.97:1 on white) |
| `neutral-700` | `#475467` | Body text secondary / labels (7.7:1) |
| `neutral-900` | `#1B2B3F` | Body text primary (14.3:1) |

### 3.3 Semantic (status) colours — status meaning only

| Token | Text/icon | Background | Border | Meaning |
|---|---|---|---|---|
| `success` | `#1E7A46` | `#ECF7F0` | `#A6D9B8` | Completed, joined, approved |
| `warning` | `#8A4B00` | `#FFF4E5` | `#F5C98B` | Needs attention, near readiness, pending |
| `danger` | `#B42318` | `#FEF0EF` | `#F4B4AE` | Errors, destructive actions, blocked |
| `info` | `#0A6FA8` | `#EAF4FB` | `#A9D3EE` | Neutral information, processing |

Status must never rely on colour alone: every badge pairs colour with text and an icon (WCAG 1.4.1).

### 3.4 Domain colour mapping

| Domain element | Token |
|---|---|
| Readiness «عرض جاهز» | success |
| Readiness «عرض قريب» | warning |
| Readiness «فجوة عرض» | neutral-700 on neutral-50 (a gap is information, not an error) |
| Pipeline statuses 1–6 | info (current), neutral (past) |
| Joined (confirmed) | success |
| Closed | neutral (never danger — closing is not a failure of the person) |
| Required skill matched / missing | success icon / warning icon (not danger) |

## 4. Typography

| Role | Arabic | Latin | Licence |
|---|---|---|---|
| UI + content | **IBM Plex Sans Arabic** (provisional, TR §160.2) | **IBM Plex Sans** (same superfamily, harmonized metrics) | SIL OFL 1.1 |
| Fallback | Noto Sans Arabic | Noto Sans | OFL |
| Code / IDs | IBM Plex Mono | IBM Plex Mono | OFL |

Self-host fonts (residency, performance); subset Arabic + Latin; `font-display: swap`; preload the regular weight.

**Type scale** (rem, 16 px base; Arabic needs more line height than Latin):

| Token | Size | Line height (ar / en) | Weight | Use |
|---|---|---|---|---|
| `display` | 2.25 | 1.5 / 1.25 | 700 | Landing hero only |
| `h1` | 1.75 | 1.5 / 1.3 | 700 | Page title |
| `h2` | 1.375 | 1.55 / 1.35 | 600 | Section title |
| `h3` | 1.125 | 1.6 / 1.4 | 600 | Card title |
| `body-lg` | 1.0625 | 1.8 / 1.6 | 400 | Reading text (reasons, consent texts) |
| `body` | 0.9375 | 1.75 / 1.55 | 400 | Default UI text |
| `label` | 0.875 | 1.6 / 1.45 | 500 | Form labels, table headers |
| `caption` | 0.8125 | 1.6 / 1.4 | 400 | Meta, timestamps, version stamps |

Rules (AUI §2.2): no letter-spacing on Arabic; no all-caps for Latin labels; no italics for Arabic (use weight or colour for emphasis); minimum Arabic body size 15 px; line length 45–75 characters for reading text; Arabic quotation marks « » in prose; Arabic punctuation ، ؛ ؟ without a preceding space.

## 5. Spacing, sizing, grid

- **Spacing scale** (4 px base): `0, 1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48, 16=64`.
- **Touch targets**: min 44×44 px (mobile), 36 px height desktop controls.
- **Grid**: 12 columns desktop (≥ 1280: max content width 1200 px, gutter 24), 8 columns tablet (768–1279, gutter 20), 4 columns mobile (< 768, gutter 16, margin 16).
- **Layouts**: *App shell* = header 64 px + inline-start side nav 264 px (collapsible to 72 px) + content. *Workspace* (reviewer) = list pane + detail drawer (inline-end, 480 px). *Form* = single column max 640 px. *Seeker mobile* = bottom tab bar 64 px.
- **Breakpoints**: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.

## 6. Shape, elevation, motion

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 6 px | Inputs, chips |
| `radius-md` | 10 px | Buttons, cards |
| `radius-lg` | 16 px | Dialogs, drawers, large panels |
| `radius-full` | 999 px | Badges, avatars |
| `shadow-1` | `0 1px 2px rgba(11,48,94,.06), 0 1px 3px rgba(11,48,94,.08)` | Cards |
| `shadow-2` | `0 4px 12px rgba(11,48,94,.10)` | Popovers, dropdowns |
| `shadow-3` | `0 12px 32px rgba(11,48,94,.16)` | Dialogs, drawers |
| `motion-fast` | 120 ms ease-out | Hover, focus |
| `motion-base` | 200 ms ease-out | Drawers, popovers |

Honour `prefers-reduced-motion` (disable non-essential transitions). Borders preferred over shadows for flat surfaces.

## 7. Iconography

- Library: **Lucide** (ISC licence), 1.5 px stroke, 20 px default (16 / 24 variants).
- **Direction-aware** (mirror in RTL via `rtl:-scale-x-100` or `[dir=rtl] .icon-directional`): chevrons, arrows (back/forward), pagination, breadcrumb separators, "send", "reply", "log out/in", "external link" arrow, text-align icons, list indent, undo/redo, progress steppers. (AUI rtl-engineering §4)
- **Never mirror**: search, check, clock, calendar, phone, user, settings, lock, upload/download (vertical), charts' own data, logo, media play (convention: play stays pointing right per Material guidance), question/info marks.
- Icons never stand alone for meaning: always a visible label or `aria-label`.

## 8. Voice, tone and microcopy (Arabic-first)

Tone: respectful, direct, plain Modern Standard Arabic; address the user in second person singular gender-neutral where possible (prefer verbal nouns and imperatives that avoid gender marking; where unavoidable use masculine generic per Arabic convention, or rephrase). English is written separately, not back-translated.

**Grammar rules (AUI §1.1, §3)**

| Element | Form | Example (ar) | Example (en) |
|---|---|---|---|
| Buttons | Verbal noun (مصدر) | حفظ · نشر الوظيفة · اعتماد القائمة · رفع السيرة | Save · Publish vacancy · Approve shortlist · Upload CV |
| Field hints / placeholders | Imperative | أدخل رقم جوالك · اختر المدينة | Enter your mobile number · Choose a city |
| Statuses | Participle / passive | منشورة · قيد المراجعة · مكتمل · أُرسلت الدعوة | Published · Under review · Completed |
| Success | Internal passive, no «تم» | حُفظت التغييرات · نُشرت الوظيفة · اعتُمدت القائمة | Changes saved · Vacancy published |
| Errors | Incapacity, not failure | تعذّر رفع الملف. حاول مرة أخرى. | We couldn't upload the file. Try again. |
| Prohibition | Jussive | لا تُغلق الصفحة أثناء الرفع | Don't close the page while uploading |
| Possession | Attached pronoun | سيرتك · ملفك · منشأتك | your CV |

**Counted nouns** use `formatArabicPlural()` (6 CLDR categories, dual case aware): «لا توجد ترشيحات» · «ترشيح واحد» · «ترشيحان» · «3 ترشيحات» · «11 ترشيحًا» · «100 ترشيح». Never `count + " " + noun`.

**Core microcopy library (excerpt)**

| Key | Arabic | English |
|---|---|---|
| `auth.otp.hint` | أدخل الرمز المكوّن من 6 أرقام المرسل إلى جوالك | Enter the 6-digit code sent to your phone |
| `auth.otp.resendIn` | إعادة الإرسال بعد {seconds} ثانية | Resend in {seconds} s |
| `auth.otp.locked` | تجاوزت عدد المحاولات. أعد المحاولة بعد {minutes} دقيقة | Too many attempts. Try again in {minutes} min |
| `cv.upload.limits` | ملف PDF أو DOCX، بحد أقصى 5 ميغابايت | PDF or DOCX, up to 5 MB |
| `cv.status.scanning` | يُفحص الملف… | Checking the file… |
| `cv.status.extracting` | تُستخلص المهارات من سيرتك… | Extracting skills from your CV… |
| `skills.evidence` | ورد في سيرتك: «{span}» | From your CV: "{span}" |
| `match.disclaimer` | هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة. | This is an assistive automated recommendation, not an acceptance or hiring decision. Nominations follow the approved human procedures. |
| `match.version` | إصدار النموذج {model} · إعداد الترجيح {config} | Model {model} · Scoring config {config} |
| `review.reasonRequired` | اذكر سبب القرار | State the reason for this decision |
| `review.publish.confirm` | ستُرسل القائمة المعتمدة إلى المنشأة. | The approved shortlist will be shared with the establishment. |
| `vacancy.tag.note` | معلومة إرشادية، لا مشورة نظامية. المصدر: {source} · آخر تحديث: {date} | Guidance, not legal advice. Source: {source} · Updated: {date} |
| `joining.label` | باشر العمل (بتأكيد المنشأة) | Joined (confirmed by establishment) |
| `state.permissionDenied` | لا تملك صلاحية الوصول إلى هذه الصفحة. | You don't have access to this page. |
| `state.sessionExpired` | انتهت الجلسة لعدم النشاط. سجّل الدخول من جديد. | Your session expired due to inactivity. Sign in again. |
| `privacy.withdraw.effect` | سيتوقف استخدام بياناتك في المطابقة خلال 24 ساعة. | Your data will stop being used for matching within 24 hours. |

Verification gate before merging any copy: AUI §3.1 and §3.2 checklists (no «تم + مصدر», no «الخاص بك», no «بشكل», no «قم بـ/يرجى», Arabic punctuation, Waw attached).

## 9. Arabic-first and RTL implementation rules

| Topic | Rule |
|---|---|
| Direction | `<html lang="ar" dir="rtl">` rendered server-side on first byte; English routes `lang="en" dir="ltr"`; never toggle direction client-side (AUI §5) |
| CSS | Logical properties only: `margin-inline-*`, `padding-inline-*`, `inset-inline-*`, `border-inline-*`, `text-align: start/end`. Tailwind: `ms/me/ps/pe/start/end` utilities; ESLint/stylelint rule bans `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left/right` |
| Layout mirroring | Side nav at inline-start; drawers open from inline-end; progress/steppers flow from inline-start; tables' first column at inline-start |
| BiDi isolation | Wrap user-generated and mixed values in `<bdi>`; wrap numeric ranges, ratios, versions, phone numbers, IDs in `<span dir="ltr">` (e.g. `<span dir="ltr">1 / 5</span>`, `<span dir="ltr">09:00 – 10:00</span>`); use `unicode-bidi: isolate` in components that render arbitrary text (reason text, CV spans, skill names) |
| LTR inputs | Phone, email, OTP, URLs, numbers, IDs: `dir="ltr"` + `text-align: start`, `inputmode` set (`tel`, `numeric`, `email`), `autocomplete` tokens (`one-time-code` for OTP) |
| Trailing adornments | `inset-inline-end` for clear/visibility buttons; `padding-inline-end` on the input |
| Numerals | Latin digits (0–9) by default in UI and data (consistent with mixed content, IDs, phone numbers) `[RECOMMENDED; OD-20]`; Arabic-Indic digits available via `Intl` option if the Client prefers |
| Dates | Gregorian default `Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn')`; Hijri display option via `ca-islamic-umalqura` shown as secondary line or per-user setting (N12, OD-17); time zone fixed `Asia/Riyadh`; relative times («قبل 5 دقائق») via `Intl.RelativeTimeFormat` |
| Currency | If salary appears in offers: `Intl.NumberFormat('ar-SA',{style:'currency',currency:'SAR'})`; adopt the new Saudi Riyal symbol only once fonts render it |
| Plurals | ICU `plural` in next-intl (6 Arabic categories); helper `formatArabicPlural()` for composed strings |
| Text wrapping | No hyphenation for Arabic; `overflow-wrap: anywhere` for long Latin tokens inside Arabic; avoid truncating Arabic mid-word — use line clamp with full text in tooltip/`title` |
| Search | Normalize Arabic for matching (alef forms, taa marbuta/haa, yaa/alef maqsura, diacritics, tatweel) in skill and taxonomy search, both client hints and server |
| Charts | Category axes and time axes start at inline-start (time flows right-to-left in Arabic, TR §160.3); legends at inline-start; number labels LTR-isolated |
| Icons | Mirror only directional icons (§7) |
| Translation contract | `ar` catalogue defines the schema; `en` must `satisfies` it — missing keys fail the build (AUI §6); AST-based lint (`no-raw-text`) forbids hard-coded strings in JSX |

## 10. Components

Every component supports seven states: default, hover, focus, disabled, loading, error, success (TR §160.4), and both directions.

| Component | Key specs |
|---|---|
| **Button** | Variants: primary (azure-700 fill, white text), secondary (white, navy border/text), tertiary (text only), danger (danger fill, only for destructive confirmations). Sizes 36/44 px. Loading shows spinner at inline-start and keeps width. Labels = verbal nouns |
| **Link** | azure-700, underline on hover/focus; external links show directional icon |
| **Text field** | Label above (never placeholder-only); hint below; error replaces hint with icon + text, `aria-invalid`, `aria-describedby`; character counter for long text |
| **OTP input** | 6 boxes, `dir="ltr"`, auto-advance, paste support, `autocomplete="one-time-code"` |
| **Select / Combobox** | Radix-based; taxonomy combobox with Arabic-normalized search and bilingual labels; async loading state |
| **Checkbox / Radio / Switch** | Control at inline-start, label follows it (mirrors automatically between directions); whole row is the hit target |
| **File upload** | Drop zone + button «اختيار ملف»; constraints line; staged progress (upload → scan → parse → extract); retry; replace |
| **Badge (status)** | Icon + text + semantic colour; pipeline and lifecycle badges from a single mapping |
| **Reason card** | Reason text (body-lg), evidence chip(s) opening drawer, component tag (e.g. «مهارة أساسية»), positive/neutral/missing icon; never shows another candidate's data |
| **Score display** | Composite score as number (reviewer) + 5 component bars with labels; employer view shows fit band (OD-16) + reasons; version stamp below |
| **Readiness indicator** | Badge + one-line explanation + popover with rule |
| **Status timeline** | Vertical, newest at top, each entry: status, date (Gregorian [+Hijri]), actor role, reason if closed |
| **Classification card** | Four labelled axes; "suggested by system" vs "confirmed by you" markers; localization tag with note, source, date |
| **Data table** | Sticky header, first column at inline-start, numeric columns `dir="ltr"` aligned end, row actions in overflow menu at inline-end, pagination (directional arrows), column visibility, empty/loading/error rows, responsive → card list < md |
| **Filter chips** | Removable chips, "clear all", count badge |
| **Tabs** | Underline style, keyboard arrows follow direction |
| **Dialog** | For confirmations and short forms; consequential dialogs include reason field; focus trap; Escape closes (except during submit) |
| **Drawer** | Opens from inline-end; 480 px desktop, full-screen mobile; used for evidence, add-candidate, details |
| **Toast** | Bottom inline-end desktop, top on mobile; success auto-dismiss 5 s; errors persist until dismissed; `role="status"`/`alert` |
| **Inline alert / banner** | Info, warning, danger; used for page-level states (pending activation, cost-cap delay) |
| **Empty state** | Icon (line), title, one sentence, single primary action |
| **Skeleton** | Matches final layout; shimmer disabled with reduced motion |
| **Stepper** | First-run seeker (3 steps), vacancy creation (details → classification & skills → publish) |
| **Disclaimer block** | Fixed component for `match.disclaimer`, always visible near reasons, not dismissible |
| **Version stamp** | Caption text with model + config version, `dir="ltr"` isolated values |
| **Stage track** (Phase 2) | Horizontal, direction-aware; past stages filled with gradient segments, current stage label bold, future stages neutral; used in the vacancy file and seeker nomination detail |
| **Reason chip** (Phase 2) | Compact chip: check icon + skill (teal-700 on white, teal-400 border) for matched; «فجوة: …» (warning ink, warning border) for gaps; never red |
| **Approved-by line** (Phase 2) | Person icon + «اعتمدها المختص {الاسم}، {مختص المنصة / مختص المنشأة}، {التاريخ}»; affiliation from configuration (doc 19); not a certification badge |
| **Fit marker** (Phase 2) | Three-segment bar + text label (عالية / جيدة / متوسطة); never colour alone |
| **Vacancy file layout** (Phase 2) | Header with actions, stage track, tabs (summary, classification, shortlist, pipeline, decision record), side panel for classification and help; collapses to single column under 900 px |
| **Language switch** | Header control showing the other language's name («English» / «العربية»); switches `lang`/`dir` via route, keeps the current screen |

## 11. Forms and validation

- Validate on blur and on submit; never on each keystroke for Arabic text (IME composition). Respect `compositionstart/end`.
- Shared schemas (`packages/contracts` zod) for client + server; server errors map by `code` to bilingual messages.
- Error summary at top for long forms with links to fields; first invalid field receives focus.
- Phone: accept `05XXXXXXXX`, `5XXXXXXXX`, `+9665XXXXXXXX`, Arabic-Indic digits normalized to Latin; store E.164.
- Names and free text accept Arabic and Latin; trim, collapse spaces, strip tatweel for search keys only (store as typed).
- Required markers: «(إلزامي)» text, not asterisk alone.
- Autosave drafts for vacancy and profile forms with «حُفظت المسودة» status.

## 12. Tables and data visualization

- Use tables for operational lists; use charts only for the six indicators and AI monitoring (no decorative charts).
- Indicator tiles: value, unit, period, comparison to previous period (optional), freshness stamp, info popover with definition (doc 03 §6).
- Chart types: bar (counts by job family), line (trend over periods), funnel-like stacked bar for pipeline conversion. Palette: navy, azure-700, teal-700, neutral-500 — max 4 series; status colours never used for categories.
- Accessibility: every chart has a data-table alternative and text summary; patterns/markers in addition to colour.
- RTL: time axis starts at inline-start; tooltips isolated.

## 13. Notifications and alerts (in-app)

| Type | Component | Example |
|---|---|---|
| Action result | Toast | «نُشرت الوظيفة.» |
| Page condition | Banner | «منشأتك بانتظار التفعيل. يمكنك إعداد مسودات الوظائف الآن.» |
| Field error | Inline | «أدخل رقم جوال سعوديًا صحيحًا.» |
| Blocking error | Error state | «تعذّر تحميل البيانات.» + «إعادة المحاولة» |
| Processing | Inline progress | «تُستخلص المهارات…» |

SMS/email templates (P1) follow the same voice; no sensitive content in SMS (TR §156).

## 14. Screen states (mandatory for every screen — UX-02)

| State | Pattern |
|---|---|
| Loading | Skeleton of final layout; for > 10 s operations, staged progress text |
| Empty | Empty-state component with the one next action |
| Error | Error state with retry; correlation ID in caption for support (no PII) |
| Success | Toast or inline confirmation; next-step guidance |
| Permission denied | SH-07 pattern; neutral message; link home |

## 15. Accessibility (WCAG 2.1 AA)

Contrast ≥ 4.5:1 text (verified for all tokens above), ≥ 3:1 UI components and focus indicators; visible focus ring (2 px `brand-blue-900` + 2 px white offset); full keyboard operability (reviewer reorder via buttons/shortcuts, not drag only); semantic landmarks; `lang` attribute on mixed-language fragments (`<span lang="en">`); screen-reader labels in the UI language; error announcements via live regions; zoom to 200 % without loss; tested with NVDA/JAWS (Windows) and VoiceOver (iOS/macOS) in Arabic.

## 16. Tokens (implementation sketch)

```css
:root {
  --color-brand-navy-800: #0B305E;
  --color-brand-blue-900: #043D78;
  --color-brand-azure-500: #0880C0;
  --color-brand-azure-700: #0A6FA8;
  --color-brand-teal-400: #14B1B9;
  --color-brand-teal-700: #0E7C83;
  --color-canvas: #F6F7F9;
  --color-surface: #FFFFFF;
  --color-border: #E1E6ED;
  --color-text: #1B2B3F;
  --color-text-muted: #475467;
  --color-text-subtle: #667085;
  --color-success: #1E7A46; --color-success-bg: #ECF7F0;
  --color-warning: #8A4B00; --color-warning-bg: #FFF4E5;
  --color-danger:  #B42318; --color-danger-bg:  #FEF0EF;
  --color-info:    #0A6FA8; --color-info-bg:    #EAF4FB;
  --font-sans: "IBM Plex Sans Arabic", "IBM Plex Sans", "Noto Sans Arabic", system-ui, sans-serif;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 16px;
}
:lang(ar) { line-height: 1.75; }
:lang(en) { line-height: 1.55; }
```

Tokens are exported from `packages/ui/tokens` as CSS variables, a Tailwind theme, and a Figma variables JSON so that design and code share one source.
