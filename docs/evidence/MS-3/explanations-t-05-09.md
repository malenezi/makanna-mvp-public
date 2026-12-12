# T-05-09 Explanations (A06): evidence

Status: **In Review** (12 Dec 2026). Local evidence only: GitHub Actions is refused for billing, so
none of this is CI-verified. Synthetic data only. No model call: the optional phrasing step is built
and tested with stand-in phrasers but no phraser is configured (real model calls are not approved).

Requirements: C4.2, AI-05, AI-08, ADR-012. Acceptance criteria (doc 13): "≥ 3 reasons per result; no
ungrounded skill cited".

## What was built

| Part | Where | What it does |
|---|---|---|
| Reason codes | AI `makanna_ai/explanations/reasons.py` | Builds reasons from the scorer's components and evidence: required coverage, required gaps (or "no gaps"), related skills that earned partial credit, experience, qualification, languages, location (flag), preferred coverage, profile closeness. Each reason is `{code, params, text: {ar, en}, phrasing}`. Parameters cite skill and language codes and numbers only |
| Bilingual templates | AI `makanna_ai/explanations/templates.py` (`reasons-v1`) | Arabic and English text for every code. Label-and-colon forms so no count is written next to a noun; Arabic dual for two gaps or two languages; gaps phrased as gaps (doc 17 §6); the location reason says it is a flag that excludes nobody (D-20) |
| Grounding validator (AI) | AI `makanna_ai/explanations/grounding.py` | Parameters: each cited skill is held or missing exactly as the code says, each number equals the released input. Text: each cited label appears, no label of another known skill or language appears in either language, every number written comes from the parameters, no markup or links. At least 3 and at most 16 reasons. A result that fails stops the run (`EXPLANATION_UNGROUNDED`) |
| Optional phrasing | AI `makanna_ai/explanations/phrasing.py` | Off. A phraser would go through the model gateway; whatever it returns must pass the same text check, otherwise the template text is kept and counted (`phrasingRefused`) |
| Core grounding check | core `match-runs/domain/match-run.ts` `validateReasons` | Independent of the AI service: at least 3 reasons, known codes, text in both languages, `phrasing` template or model; matched skills must be in the skills released for that seeker, gaps among the vacancy's required skills and not held, related skills held. Any problem refuses the whole result set (400, values never echoed) |
| Labels | core `MatchRunService.labels` | The match input carries the Arabic and English names of the vacancy's skills, their related skills and the vacancy's languages (reference data only; language names from CLDR) |
| Storage | migration `0020_match_reasons` | `match_results.reasons`, `released_skills`; `match_runs.required_skills`, `preferred_skills`, `explanation_version`. Check: a scored result has at least 3 reasons (NOT VALID: earlier T-05-08 rows are replaced by the next run) |
| Versions | audit `match_run.scored` | `model_version` = `scorer=composite-v1;config=scoring-v0-provisional;explanations=reasons-v1` |
| Not applicable checks | core `CandidatePoolService` | A check the vacancy does not ask for (no city, minimum or level) is now `null`, so no reason claims a met location that was never asked |

Similarity bands (high ≥ 0.75, medium ≥ 0.60, low below) are display wording in `reasons-v1`: they
never change rank or eligibility. They are provisional and change only with a new template version.

## Tests (local)

| Suite | Result |
|---|---|
| AI full suite with local NER and BGE-M3 copies | 392 passed, 7 skipped (live clamd only) |
| AI `tests/test_explanations.py` | 21 tests: exact Arabic and English texts, dual forms, capped lists, three-reason minimum on a vacancy with no optional criteria, validator refusals (skill not held, held skill named as gap, false "no gaps", wrong years, unknown code, fewer than three, uncited skill in either language, numbers not in evidence, markup), 200 random candidates all grounded, phrasing that cites an absent skill falls back, phraser errors keep the template |
| core unit | 472 passed (`match-run-domain.test.ts` adds 3 for `validateReasons`) |
| core integration (fresh database) | 197 passed, 1 skipped; `match-runs.int.test.ts` checks labels in the input, refuses ungrounded or short reasons and one-language text, stores 3 reasons per result and the version |
| tsc, eslint, ruff, mypy, Redocly | clean (Redocly: 6 earlier warnings, none new) |

## Live run (real worker and AI service, BGE-M3, 10,010 synthetic seekers)

Command: `SYNTHETIC_LOAD=1 OWNER_URL=postgres://ci@localhost:5432/makanna node infra/load/match-pool-10k.cjs run <establishment> 20`
with the core environment loaded.

- 20 runs, 0 failures, 200 scored each; match run p50 1.03 s, p95 1.07 s, max 1.13 s (with reasons;
  T-05-08 without reasons: p95 1.11 s).
- 4,000 scored results: every one has reasons; minimum 7, maximum 8 per result.
- SQL audit over all 28,001 stored reasons, independent of both validators: 0 matched skills not in
  the released profile, 0 gaps the seeker holds, 0 related skills not held.
- Codes seen: SIMILARITY, PREFERRED_MATCHED, REQUIRED_MATCHED 4,000 each; EXPERIENCE_MET 3,469;
  LOCATION_FLAG 2,777; REQUIRED_GAPS 2,776; QUALIFICATION_BELOW 2,212; QUALIFICATION_MET 1,788;
  REQUIRED_NO_GAPS 1,224; LOCATION_MET 1,223; EXPERIENCE_BELOW 531; REQUIRED_RELATED 1. The load
  vacancies ask for no language, so language reasons are covered by the unit tests only.

Top-ranked result of one run (synthetic):

| Code | Arabic | English |
|---|---|---|
| REQUIRED_MATCHED | المهارات المطلوبة المتوفرة: 2 من 2 (مبيعات الشركات، إدارة علاقات العملاء) | Required skills held: 2 of 2 (B2B sales, CRM management) |
| REQUIRED_NO_GAPS | ظهرت في الملف كل المهارات المطلوبة | Every required skill appears in the profile |
| EXPERIENCE_BELOW | سنوات الخبرة: 1.9، وهي دون الحد الأدنى المطلوب: 5 | Years of experience: 1.9, below the minimum asked: 5 |
| QUALIFICATION_BELOW | المؤهل دون المستوى المطلوب | Qualification below the level asked |
| LOCATION_FLAG | مدينة الوظيفة ليست مدينة الإقامة ولا من المدن المفضّلة، وهذه ملاحظة لا تستبعد أحدًا | The vacancy city is neither the home city nor a preferred city; this is a flag and excludes nobody |
| PREFERRED_MATCHED | المهارات المفضّلة المتوفرة: 0 من 2 | Preferred skills held: 0 of 2 |
| SIMILARITY | تقارب الملف ووصف الوظيفة: عالٍ | Closeness of the profile to the vacancy description: high |

## Limits and what remains

- Reasons are stored, not yet shown: the reviewer and employer screens (L1/L2/L3 of doc 17 §6, RV-02,
  EM-07) are MS-4 work. Which reasons each role sees (seeker: positive reasons and gaps) is a display
  rule for those screens.
- Readability of the wording has not been tested with people (UX-03; CF-12 deferred).
- Model phrasing stays off until real model calls are approved (OD-05); the check that guards it is
  tested with stand-in phrasers only.
- The independent injection corpus (T-11-04) is still to be built; reason text comes only from
  templates and reference labels, never from CV or vacancy text.
