# M05 reference data

Versioned taxonomy shared by every tenant: job families, occupations, skills, economic activities and localization decisions (T-04-03, T-04-04).

- **Versions.** A dataset is imported whole as one version (`draft`), then published. Publishing retires the current version in the same transaction, so every reader sees one consistent set of codes. A retired version can be published again (rollback). At most one version is published.
- **Writes.** Only the importer writes (`pnpm --filter @makanna/core-api ref:import <file> [--draft]`, `ref:import --publish <code>`), on the owner connection. The application role can only read `ref`. Import and publication are audited (`taxonomy.version_imported`, `taxonomy.version_published`) and publication emits the outbox event `taxonomy.version_published`.
- **Validation.** Codes are unique, every occupation and skill references a known family, decisions reference known occupations with valid dates. All problems are reported at once and nothing is written.
- **Search.** `GET /api/v1/reference/{job-families,occupations,skills,economic-activities}?q=&family=&limit=` reads the published version. `ref.normalize_ar` folds Arabic spellings in SQL with the same rules as `normalizeArabic` in `packages/i18n` (parity tested); prefix matches come first; LIKE wildcards typed by people are literal.
- **Localization guidance (C3.7).** `GET /api/v1/reference/occupations/{code}` returns the decision in effect today (Asia/Riyadh) with its source and update date, flagged `guidanceOnly`. It never filters candidates and never enters a score (BR-07).
- **Open decision.** OD-06 (which taxonomy) is open. `data/reference/dev-sample-v0/` is a development sample flagged `sample: true`; it is not an official classification and its localization decisions are not real.
