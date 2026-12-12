# Vacancy extraction and occupation suggestion (T-05-06, 11 Dec 2026)

Status: **In Review.** Built and verified locally on synthetic data only. Required CI has not run: GitHub Actions refuses every job for billing. Local results here are not CI evidence. No real model was called, the spending cap stays at zero, and no cloud resource was used.

Task criterion (doc 13): "Required vs preferred; occupation suggestion with confidence." Requirements: AI-03, C3.5, C3.6.

## What it does

The employer asks for suggestions from the vacancy's title and description. The AI service masks the text, then suggests skills and up to three occupations. The core stores the suggestions. **Nothing becomes a vacancy skill or the vacancy's occupation on its own.** The employer adds skills and chooses the occupation through the existing commands, then confirms the classification and skills before publishing (C3.5, BR-06).

| Requirement | How it is met | Proof |
|---|---|---|
| Required vs preferred | Importance comes from a cue in the same clause, then the same line («يشترط»، «يفضل»، "required", "a plus"), or from the section heading («المتطلبات»، «المهارات المفضلة»، "Requirements", "Nice to have"). A cue overrides the section. `importanceBasis` records which one (`cue`, `section`, `none`). | `test_required_preferred_and_not_required_from_sections_and_cues`, `test_cue_in_the_clause_overrides_the_section`; evaluation importance accuracy 1.0 where the text states it |
| Importance is never guessed | No cue and no section: importance is empty, flag `importance_unstated`, status `needs_review`. Mentions that disagree: empty, flag `importance_conflict`. Core refuses a `suggested` skill without stated importance. | `test_importance_is_never_guessed`, `test_conflicting_importance_is_flagged_not_resolved`; evaluation `unstatedLeftEmpty` = 1.0 |
| "Not required" is not offered as a requirement | «لا يشترط»، «غير مطلوب»، "not required" mark the mention `negated` (confidence capped at 0.20). Core refuses to save such a skill as `extracted`. | evaluation `distractorsNotOffered` = 1.0; core `extractedEvidence` test; live run (acc.vat, hr.recruit) |
| Occupation suggestion with confidence | Up to three occupations, each with a score, a confidence category (high ≥ 0.75, medium ≥ 0.45, low; provisional configuration) and reason codes: the title names the occupation, the description names it, which core skills were found (with the total), which were missing. The longest name wins («محاسب حسابات دائنة» over «محاسب» inside it). No signal gives an empty list and the limitation `no_occupation_signal`: the employer chooses by hand. | `test_occupations_top_three_with_category_and_reasons`, `test_skills_alone_give_a_low_or_medium_suggestion`, `test_no_signal_leaves_the_choice_to_the_employer` |
| Suggestion kept apart from the employer's choice (C3.6) | The top occupation is stored as `suggested_occupation_code` on the classification card and shown as `classification.suggestedOccupation`. `classification.occupation` stays the employer's choice; readiness still reports `occupation_missing` until the employer chooses. | integration test "stores suggestions as suggestions" |
| Evidence spans in the employer's text | Every evidence item points into the title or the description exactly as the employer wrote it (diacritics and tatweel included), with the masked context around it, the lexicon term and the section. Core checks every span against the released text. | `test_evidence_spans_point_into_the_text_the_employer_wrote`; evaluation `spansInText` = 1.0 over 272 spans; live run |
| Provenance of `extracted` skills (C3.5) | A skill saved as `extracted` must be one of the current, not outdated, not negated suggestions. Its evidence is the suggestion's masked context, never text sent by the client. Anything else is refused (400) and must be saved as `added`. | integration test "keeps provenance"; `vacancies.int.test.ts` now asserts that a client-claimed `extracted` is refused |
| Contact details never become evidence | The title and description are masked (rules plus the configured NER layer) before extraction. Emails, phone numbers and names in a description become placeholders. Evidence that touches a placeholder is dropped. | `test_contact_details_are_masked_and_never_evidence`, `test_named_person_in_a_description_is_masked_by_the_ner_layer`; live run: 0 occurrences in stored suggestions, audit and logs |

## Flow and checks

1. `POST /api/v1/vacancies/{id}/extraction` (`vacancy.update`, Idempotency-Key, 202). The employer must see the vacancy (tenant and HR scope); a closed vacancy or an empty description is refused. The core records the SHA-256 of title and description and creates an `extract_vacancy` job. The same text asked again returns the open request. Changed text supersedes it: the old job is cancelled (`SUPERSEDED`).
2. Signed `GET /internal/ai-jobs/{jobId}/vacancy-input`: released only for the vacancy's current job, while it is editable and its text is unchanged. Otherwise 409 `EXTRACTION_NOT_ALLOWED`.
3. The AI service masks, extracts and sends the suggestions on a signed `PUT …/vacancy-suggestions`, under the same checks. The core validates them (closed vocabulary, spans within the released text, `suggested` only when explicit, unflagged and of stated importance, occupations ordered, at most three). It drops codes outside the published taxonomy and counts them. A lexicon for another taxonomy version stores nothing (`taxonomyMismatch`).
4. The job result carries counts and versions only. On `ai_job.completed` the extraction becomes `completed` or `failed` with its code.
5. `GET /api/v1/vacancies/{id}/extraction` (`vacancy.read`) shows the suggestions with reference names, what is already saved, and `outdated` when the title or description changed since.

Audit (BR-08): `vacancy.extraction_requested` (employer), `vacancy.suggestions_stored` (system, with extractor, lexicon and masking versions, counts, unknown codes, mismatch, suggested occupation and masked entity counts), `vacancy.extraction_completed` or `vacancy.extraction_failed`, and `vacancy.skills_changed` now lists the skills saved as extracted. No vacancy text and no context is written to the audit.

## Verification (local, not CI)

| Check | Result |
|---|---|
| AI service pytest | 301 passed, 7 skipped (the real-clamd tests need the env var); ruff, format and mypy clean |
| New AI tests | `tests/test_vacancy_extraction.py`: 21 |
| Core unit | 461 passed (new `test/vacancy-suggestions-domain.test.ts`: 8); eslint and tsc clean |
| Core integration, fresh database | 172 passed, 1 skipped, 17 files (new `test/integration/vacancy-extraction.int.test.ts`: 9; cross-tenant fixture added for `core.vacancy_extractions`) |
| Contract | redocly valid (6 warnings, unchanged); types regenerated; permission matrix tests 307 passed |
| Synthetic evaluation | `vacancy-eval-2026-12-11.json`, 60 cases, below |
| Live cross-service run | Below |

### Synthetic evaluation (labelled by construction)

| Set | Skill F1 | Importance accuracy | Unstated left empty | Distractors not offered | Occupation top-1 | Top-3 | Job family |
|---|---|---|---|---|---|---|---|
| All, Arabic | 0.927 | 1.0 | 1.0 | 1.0 | 0.90 | 0.933 | 0.933 |
| All, English | 0.955 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| Duties only, Arabic | 0.750 | — | 1.0 | 1.0 | 0.70 | 0.80 | 0.80 |
| Duties only, English | 0.853 | — | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |

The `sections` and `cues` layouts name skills by their taxonomy names, so their perfect scores are a sanity check only. The `duties` layout (activity sentences, skill never named, importance never stated) is the meaningful figure. **The lexicon, the occupation names and the templates were written by the same team, so none of this is an independent estimate (CF-13 deferred). Real vacancy wording will score lower.** The lexicon was not tuned to these results.

### Live run (real AI service, real worker, local synthetic database)

Four synthetic vacancies went through the real worker, the real AI service (masking `rules-v2`, NER `none`, `vacancy-lexical-v1`, lexicon v0.2) and the real core service. The employer step used `VacancyService` in-process (same code as the controller, without the HTTP guard; the HTTP and permission layer is covered by the integration test).

| Vacancy | Result |
|---|---|
| «محاسب حسابات دائنة», Arabic, with an email and a phone number | acc.ap required (section), acc.recon required (cue «يشترط»), acc.erp preferred (section), acc.vat negated and `needs_review`. Occupation 1: acc.ap_clerk, high (title, core skills); 2: acc.accountant, low. The three suggested skills were saved as `extracted` with masked context ending «[EMAIL_1] أو [PHONE_1]». |
| "Payroll officer", English, with a name and an email | hr.payroll and hr.labor required (section), hr.hris preferred (cue "a plus"), hr.recruit negated. Occupation 1: hr.payroll_officer, high. Context shows «[PERSON_1] at [EMAIL_1]». |
| «وظيفة شاغرة», Arabic duties only | No skill, no occupation, `no_occupation_signal`: the lexicon lacks «مسير الرواتب» (singular) and «برنامج تعريفي». A real recall miss, shown as no suggestion rather than a guess. |
| "Driver", no signal | No skill, no occupation, `no_occupation_signal`. |

- Occupation: suggested only; the confirmed occupation stayed empty in every case.
- Identifiers: 0 occurrences of the synthetic emails, phone or name in stored suggestions, audit entries, core, worker or AI logs.
- Audit chain verified: 1,929 entries.
- **Found and fixed by the live run:** the first attempt failed closed because the core validator expected lower-case masked entity names while the AI service sends `EMAIL`, `PHONE`, `PERSON`. The core refused the suggestions (400), the AI service failed the job and the extraction was recorded `failed`. The validator now takes the upper-case names, and the unit and integration tests use them.

## Known limitations and open points

- Lexical matching only; paraphrases outside the lexicon are missed (live run case 3). An LLM or NER-assisted extractor can replace it behind the same output shape.
- Development sample taxonomy and lexicon (OD-06 open). The service refuses a sample lexicon in production.
- Boilerplate words can match aliases (for example "hiring" is an alias of recruitment); such matches arrive mixed or unstated and are sent for review, not presented as fact.
- Confidence and occupation thresholds are provisional configuration (`MAKANNA_AI_VACANCY_*`, `MAKANNA_AI_EXTRACTION_*`); evaluation at Gate 1 decides.
- A 400 from the core is reported by the AI service as `SUGGESTIONS_UNAVAILABLE`, the same code as an outage. A separate "rejected" code would help diagnosis; not done here.
- The employer screens (T-07-09, MS-4) still have to show the suggestions; this task delivers the API.
- Evidence files from the local runs are kept outside the repository (`/tmp/evidence/ms3-t0506/`), as for earlier tasks.
