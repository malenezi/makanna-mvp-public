# 20 · Visual Direction (Direction A approved)

Status: v0.2, 10 Dec 2026. **Decision: Direction A (logo-native) approved by Prof. Mamdouh on 10 Dec 2026** as the primary direction, to be applied consistently across the application (doc 10 v0.2). Direction B is kept below for the record only. Open: logo variants L-1…L-7 and exact gradient stops (§7); the Client's formal brand sign-off (قر-27) if required separately. The supplied logo and the current design system (doc 10) are the starting point. The interactive prototype canvas ("MAKANNA experience prototype and visual direction", https://claude.ai/artifact/NKFKu3Wxtk9KvVCR51HJVD, private to the owner until shared) shows both directions, plus the landing page, vacancy file, review workspace and seeker mobile flow in Arabic and English.

## 1. What the visual identity must communicate

From the strategy documents (doc 15): a **private Saudi platform with national scope**, serious and trustworthy, human-centred, precise. It must not look governmental (no green-and-gold state palette, no emblems), not like a consumer job board (no bright gamified colours), and not like a generic SaaS template.

Five attributes, in priority order: **trustworthy · clear · calm · precise · warm enough to be human**.

## 2. Starting point: the supplied logo

The logo (`Logo.png`, 269×71 px, raster) has:
- an Arabic wordmark «مكنّا» and Latin «MAKANNA» in navy ≈ `#0B305E`;
- a geometric mark, a ribbon-like "M" with a gradient from deep blue `#043D78` through azure `#0880C0` to teal `#14B1B9`;
- a thin vertical divider between wordmark and mark.

The logo already gives a cool, confident palette with a built-in progression (blue → teal) that maps naturally to "from vacancy to outcome". Direction A builds on it directly.

## 3. Two directions

### Direction A · "Logo-native" (recommended)

| Element | Value |
|---|---|
| Primary | Navy `#0B305E` (headers, headings, selected navigation) |
| Action | Azure-700 `#0A6FA8` (buttons, links; 5.45:1 with white) |
| Accent | Teal `#14B1B9` decorative, Teal-700 `#0E7C83` for text and icons |
| Signature | The logo gradient `#043D78 → #0880C0 → #14B1B9`, used sparingly: stage track progress, landing hero band, empty-state illustrations |
| Canvas | Cool grey `#F6F7F9`, white cards |
| Typeface | **IBM Plex Sans Arabic** (Arabic and Latin in one family; weights 400/500/600/700; open licence) |
| Shape | 8 px radius on cards, 6 px on inputs and buttons, 1 px borders, soft single-level shadow on overlays only |
| Feel | Clean, technical, institutional without being governmental |

Why recommended: directly derived from the supplied logo, so the product and the logo read as one identity; cool palette suits data-dense review screens; teal distinguishes MAKANNA from the green of public-sector platforms.

### Direction B · "Strategy deck reference"

| Element | Value |
|---|---|
| Primary | Deep navy `#0D2743` |
| Action | Blue `#105B96` |
| Accent | Teal `#18AEAD`; green `#0F705F` for success |
| Highlight | Gold `#C29D55`, sparingly (key figures, landing only) |
| Canvas | Warm off-white `#F8F7F3` |
| Typeface | IBM Plex Sans Arabic (same), or **Noto Kufi Arabic** for headings with Noto Sans Arabic for body as an alternative pairing |
| Feel | Warmer, more editorial; closer to the strategy presentations |

Risks: this palette came from a slide, not the logo (CF-09), so the logo's azure and teal gradient would sit next to a different blue; gold and green together drift towards a governmental look, which the strategy documents warn against.

### Side-by-side

| Criterion | A Logo-native | B Deck reference |
|---|---|---|
| Consistency with supplied logo | High | Medium |
| Distance from governmental look | High | Medium (gold + green) |
| Suitability for dense data screens | High (cool neutrals) | Medium (warm canvas lowers contrast slightly) |
| Warmth and approachability for seekers | Medium | High |
| Continuity with existing strategy decks | Medium | High |

A middle path is possible: Direction A palette with Direction B's warm canvas for seeker screens only. The prototype lets reviewers toggle both.

## 4. Typography (both directions)

| Role | Arabic | Latin | Size / line height (Arabic) |
|---|---|---|---|
| Display (landing only) | IBM Plex Sans Arabic 700 | same | 40 / 1.4 |
| H1 page title | 600 | 600 | 28 / 1.5 |
| H2 section | 600 | 600 | 22 / 1.5 |
| H3 card title | 600 | 600 | 18 / 1.6 |
| Body | 400 | 400 | 16 / 1.8 |
| Small / meta | 400 | 400 | 14 / 1.7 |
| Numerals, IDs | Latin digits ⟨OD-20⟩, tabular figures | | — |

Arabic needs taller line height than Latin (1.7–1.8 for body) because of ascenders, descenders and diacritics. Arabic text is never letter-spaced and never set in all caps style substitutes. Minimum body size 16 px. Alternative typefaces to test if IBM Plex Sans Arabic is rejected: Noto Sans Arabic, Readex Pro, Tajawal (lighter, more consumer).

## 5. Signature elements

| Element | Description | Where |
|---|---|---|
| Stage track | A horizontal (RTL-aware) progress line using the logo gradient, with the current stage filled | Vacancy File, seeker nomination detail |
| Reason chips | Small rounded chips with check or gap icons for match reasons | Shortlist, reviewer workspace, nomination detail |
| "Approved by a specialist" seal | A neutral stamp-like line with a person icon, name, affiliation and date (not a badge of certification) | Shortlist, candidate card |
| Fit category marker | Three-step bar (medium / good / high) with text, never colour alone | Shortlist, reviewer list |
| Illustrative-data ribbon | «تصوّر تصميمي ببيانات توضيحية» on every prototype or demo screen | Prototype, demos |

## 6. Iconography and imagery

- Icons: one outline set (Lucide or Phosphor, 1.5 px stroke), mirrored in RTL only when directional (arrows, back, progress), never mirrored for objects (clock, check, search).
- Imagery: no stock photos of people in the MVP; abstract geometric shapes derived from the logo mark for empty states and the landing page. No maps of the Kingdom, no national symbols, no government buildings.

## 7. Required logo variants (request from the Client)

| # | Variant | Format | Why needed |
|---|---|---|---|
| L-1 | **Vector master**, full lockup (Arabic + Latin + mark) | SVG and PDF (outlined text) | The PNG is 269×71 px; it blurs on high-density screens and cannot be printed |
| L-2 | **Light-on-dark (reversed)** full lockup: white wordmark, mark in a lighter gradient or white | SVG | Navy header, landing hero, dark email footer |
| L-3 | **Monochrome** positive (navy) and negative (white) | SVG | Single-colour contexts, fax/print, watermark on exports |
| L-4 | **Mark only** (the "M" ribbon), colour and white | SVG | App icon, favicon, avatar placeholder, loading state |
| L-5 | **Favicon and app icons** from L-4 | ICO 32×32, PNG 180×180, 192×192, 512×512, maskable | Browser tab, mobile home screen (PWA manifest) |
| L-6 | **Arabic-only** and **Latin-only** lockups | SVG | Arabic UI header where space is narrow; English-only exports |
| L-7 | Clear space and minimum size rules, gradient stops | PDF guideline (one page) | Confirms the sampled colours (doc 10 §3.1 values are estimates from the PNG) |

Until L-1 and L-2 arrive, the prototype uses the PNG on white only, and a white container on navy surfaces (doc 10 §2).

## 8. Accessibility checks (Direction A)

| Pair | Ratio | Passes |
|---|---|---|
| Navy `#0B305E` on white | 13.1:1 | AA, AAA text |
| White on Azure-700 `#0A6FA8` | 5.45:1 | AA text |
| Teal-700 `#0E7C83` on white | 4.97:1 | AA text |
| Neutral-500 `#667085` on white | 4.97:1 | AA text |
| Azure-500 `#0880C0` on white | 4.3:1 | Large text and graphics only |
| Teal-400 `#14B1B9` on white | 2.6:1 | Decorative only |

Direction B checks will be completed if it is selected.

## 9. What approval is requested

1. Direction A, B, or the middle path.
2. Typeface: IBM Plex Sans Arabic, or one of the alternatives for testing.
3. The logo variants L-1 to L-7 from the Client's designer.
4. Confirmation that the sampled logo colours match the master file (L-7).

Direction A approved 10 Dec 2026; doc 10 updated to v0.2; OD-09 resolved for palette and typeface (logo variants still outstanding).
