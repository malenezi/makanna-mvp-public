# Taxonomy assessment · تقييم التصنيفات المرجعية

Status: Draft v0.1 (T-00-07, MS-1), 10 Dec 2026. Requirements A2, TR-04 (taxonomy is reference data, not code). Feeds the taxonomy decision **OD-06** (Client, week 3) and T-04-03 (reference-data import).

Facts below were checked on 10 Dec 2026 where a source is cited; licence terms must be confirmed by the Client's counsel before import into production. Using a public classification as reference data does not imply any endorsement by its publisher; MAKANNA shows no government logos (private initiative).

## 1. What MAKANNA needs

| Need | Detail |
|---|---|
| Occupations | Codes and Arabic + English titles for vacancy classification and job families |
| Skills | A skill vocabulary with Arabic + English labels, synonyms, and links to occupations |
| Local fit | Saudi occupation codes used in the local labour market and statistics |
| Versioning | Stable ids; new versions imported as data (TR-04) |
| Format | Machine-readable (CSV, JSON, RDF) |
| Licence | Commercial reuse allowed with attribution |

## 2. Candidate sources

| Source | Scope | Arabic | Format | Licence (to confirm) | Mapping effort | Notes |
|---|---|---|---|---|---|---|
| **Saudi Standard Classification of Occupations** (GASTAT; unified classification, ISCO-08-based) | Occupations with codes and descriptions | Yes (Arabic primary, English available) | Published guide (PDF) and online search; machine-readable export to confirm | Public statistical classification; reuse terms to confirm | Low for occupations | Best local fit for vacancy classification; no skills layer |
| **ESCO v1.2** (European Commission) | ≈ 3,000 occupations, ≈ 13,900 skills and competences, linked | Yes: ESCO v1 is available in 26 European languages **and Arabic** | CSV, RDF, API | Commission reuse policy (free reuse with attribution); confirm | Medium: map ESCO occupations to Saudi codes through ISCO-08 | Richest open skills layer with Arabic labels; Arabic quality to spot-check |
| **ISCO-08** (ILO) | Occupation hierarchy (4 levels) | Arabic translation exists | Tables | ILO terms; confirm | Bridge only | The common key between Saudi codes and ESCO |
| **O*NET** (US) | Occupations, skills, tasks | No | CSV | CC BY 4.0 | High: English only, US structure | Useful for skill relations only, not as the primary vocabulary |
| **Commercial skill taxonomies** (e.g. Lightcast) | Large, frequently updated skills lists | Partial / varies | API, CSV | Commercial licence | Medium | Cost and dependency; not needed for the MVP |
| **Custom MAKANNA list** | Curated families and skills for the pilot | Native | Our CSV | Ours | Low to build, high to maintain | Fallback, and for local skills missing from ESCO |

## 3. Recommendation for OD-06

**Two layers joined through ISCO-08:**

1. **Occupations:** the Saudi standard classification as the primary code list for vacancies and job families.
2. **Skills:** ESCO v1.2 skills with Arabic labels, linked to occupations through ESCO ↔ ISCO-08 ↔ Saudi codes.
3. **Local extension:** a small curated list for skills and titles common in the Saudi market that ESCO lacks, each with source and date (localization-decision table, T-04-04).

Why: local codes match how establishments and statistics describe jobs; ESCO gives an open, linked skills layer that already has Arabic labels; ISCO-08 links both without a hand-built crosswalk for every occupation.

## 4. Mapping effort and import plan

| Step | Effort (estimate) | Task |
|---|---|---|
| Obtain machine-readable Saudi code list (or extract from the published guide) | 2–4 days | T-04-03 |
| Import ESCO v1.2 occupations and skills (CSV) with Arabic and English labels | 2 days | T-04-03 |
| Join Saudi codes ↔ ISCO-08 ↔ ESCO occupations; review unmatched codes | 3–5 days | T-04-03 |
| Arabic label quality spot-check for the pilot families (≥ 5 families, ≈ 300 skills) and normalization (أ/ا، ة/ه، ى/ي) | 3 days | T-04-03, `normalizeArabic` in `@makanna/i18n` |
| Curated local extension for pilot families | 3–5 days | T-04-04 |
| Admin import wizard and versioning | in plan | T-09-05 |

Pilot scope first: only the families chosen for the pilot (evaluation plan §2.1) need full skill coverage at launch; the rest are imported as codes.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Saudi code list only available as PDF | Extract once, verify by sample, record source and date; ask GASTAT for a structured file |
| ESCO Arabic labels uneven | Spot-check pilot families; local extension overrides labels with recorded source |
| Licence terms unclear | Counsel review before production import; development uses a small sample |
| Version drift | Versioned reference data; rematch triggered on taxonomy release (T-06-03) |

## 6. Decision needed

OD-06 (Client, week 3): accept the two-layer recommendation, or choose a single source. Until then development uses a small sample taxonomy, which does not block MS-1 or MS-2 (doc 21).

## Sources

- ESCO languages: https://esco.ec.europa.eu/en/escopedia/esco-languages
- ESCO v1.2 launch: https://esco.ec.europa.eu/system/files/2024-05/V1.2%20Launch%20-%20ESCO%20SEC%20combined%20-%20final%20clean.pdf
- Saudi Standard Classification of Occupations (GASTAT): https://stats.gov.sa/en/saudi-standard-classification-of-occupations
