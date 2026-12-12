# Skill extraction with evidence spans (T-05-05, 11 Dec 2026)

Status: **In Review.** Built and verified locally on synthetic data only. Required CI has not run: GitHub Actions refuses every job for billing. Local results here are not CI evidence. No real model was called, the spending cap stays at zero, and no cloud resource was used.

## What it does

The AI service suggests skills from a CV's **masked** text. The core stores the suggestions with the CV, and the seeker accepts or dismisses each one. Nothing becomes one of the seeker's skills on its own. An accepted skill still needs the seeker to confirm the whole skill list before matching uses it (SK-05, J-SK-1 step 8).

| Requirement from the request | How it is met | Proof |
|---|---|---|
| Each skill is linked to specific evidence spans in the original CV | Every evidence item has a span in the normalized text (core's stored `text` artifact) and in the text as extracted from the file. Spans are mapped back through the masking map, and a match that touches a masking placeholder is dropped. The page or document part is recorded. | `tests/test_extraction.py` (every span re-quoted from the source; fixture PDFs); evaluation `spansInSource` = 1.0 over 449 spans; live run below |
| Evidence has enough context | Each item carries the masked text around the span (80 characters each side, never cutting a placeholder in half), the lexicon term that matched, and the section it appears in (skills, experience, education, training, other). | `test_context_is_masked_and_carries_the_term` |
| Stated skills are told apart from inferred ones | `mode: explicit` for a taxonomy label, alias or acronym; `mode: inferred` for indicator terms only (activities or tools that suggest a skill without naming it). Every evidence item is marked too. Core rejects an inconsistent mode. | `test_explicit_and_inferred_skills_are_distinguished`; core `skill-suggestions-domain.test.ts` |
| Confidence and limitations are recorded | Rule-based confidence, written out in `linker.py`: label 0.90, alias 0.85, acronym 0.80, a skills heading +0.03, repeats up to +0.04, cap 0.97. Inferred skills score 0.60 to 0.70. Weak evidence is capped. The result lists its limitations: `lexical_matching_only`, `sample_taxonomy`, `identifier_spans_excluded`, `inferred_skills_need_review`, truncation, `ocr_not_available`. Thresholds are provisional configuration (review below 0.75, suggest from 0.50). | `test_explicit_skills_under_a_skills_heading_are_suggested_with_rule_confidence`, `test_flags_and_limitations_use_the_stable_vocabulary` |
| Unsupported or ambiguous evidence is flagged for review, not presented as fact | `status: needs_review` with flags: `inferred`, `ambiguous_term` (a term listed under two skills is reported for both, never resolved silently), `negated` ("no experience in …"), `aspirational` ("I would like to learn …"), `mixed_evidence`, `training_or_education_only`, `low_confidence`. Core refuses a `suggested` status on an inferred or flagged skill. Thresholds change status, never drop a skill. | `test_negated_aspirational_and_training_only_mentions_are_flagged_not_asserted`, `test_an_ambiguous_term_is_reported_for_every_candidate_skill_and_never_resolved`, `test_mixed_evidence_is_flagged`; evaluation `distractorsNotPresentedAsFact` = 1.0 |
| Modular, so the NER model can be integrated or replaced | Extraction sits behind a `SkillExtractor` protocol, and masking NER behind an `EntityRecognizer` protocol. Adapters: `none`, `synthetic` (tests), and `transformers`, which reads verified local files with a SHA-256 manifest, refuses pickle weights and never downloads. A configured recognizer that fails its checks fails every masking call closed and makes readiness return 503. Swapping the model is a configuration change. | `tests/test_ner.py` (14) |

## Design choices

- **Extraction v0 is deterministic and lexical** (increment 3 design §3). The benchmark found small LLMs too weak and too easy to inject for extraction. An LLM extractor stays a future gateway slot, off by default.
- **Masked text only.** The extractor never sees identifiers. Evidence context comes from the masked text, so stored snippets carry placeholders, not names or contacts.
- **Versioned lexicon per taxonomy version** (`makanna_ai/extraction/lexicons/dev-sample-v0.json`). It holds labels, aliases, acronyms and indicators for the 30 sample skills, written by hand. The service refuses the development sample lexicon in production.
- **The core decides what is stored.**
  - Suggestions are validated against a closed vocabulary, bounded sizes and the stored text length.
  - Suggestions for skills outside the published taxonomy are dropped and counted. A lexicon for a different taxonomy version drops all of them (`taxonomyMismatch`).
  - Suggestions live with the CV's derived artifacts (`derived/cv/<id>/skill-suggestions`), so replacement, deletion and erasure on withdrawal remove them through the existing paths.
- **The seeker decides.**
  - `GET /api/v1/me/cv/skill-suggestions` lists the suggestions.
  - `POST …/{skill}/accept` adds the skill as `extracted`, with confidence and masked context. It never overwrites a hand-added skill, and it withdraws the skill-list confirmation.
  - `POST …/{skill}/dismiss` dismisses a suggestion, and removes the skill if it had been accepted from this CV.
  - All three need the `cv_processing` consent, and every decision is audited.

## Automated tests (local)

| Suite | Result |
|---|---|
| AI service (`uv run pytest`) | 279 passed, 7 skipped (the 7 real-clamd tests need `MAKANNA_TEST_CLAMD_PORT`; on PR 49 they pass against real clamd). New: `test_extraction.py` 29, `test_ner.py` 14, `test_extraction_eval.py` 2, `test_process_cv.py` +3 |
| AI lint and types | ruff check, ruff format, mypy (strict): clean |
| Core unit (`pnpm test`) | 443 passed. New: `skill-suggestions-domain.test.ts` 7; `cv-processing-domain.test.ts` updated |
| Core integration (fresh Postgres 16 database) | 163 passed, 1 skipped (16 files). New: `skill-suggestions.int.test.ts` 9 |
| Contract, lint, secrets, dependencies | redocly valid; core eslint and tsc clean; `lint:root`, `secrets:check`, `deps:check` (315 modules) passed |

The integration tests cover:

- storage and display;
- accept, repeat, dismiss and confirmation withdrawal;
- no overwrite of hand-added skills;
- unknown skills, other people (404) and missing consent (403);
- unpublished codes and taxonomy mismatch;
- malformed spans and flagged plain suggestions (400);
- replacement, deletion and withdrawal erasure, all of which remove the suggestions and the skills accepted from them;
- audit content: codes, counts and versions only, never CV text.

## Extraction evaluation (synthetic, labelled by construction)

Source: `extraction-eval-2026-12-11.json`, produced by `python -m makanna_ai.evaluation.extraction_eval`. F1 here counts every suggestion that is not negated or aspirational. "Plain precision" counts only the `suggested` ones.

| Set | Language | Cases | Precision | Recall | F1 | Plain precision |
|---|---|---|---|---|---|---|
| Benchmark CVs (activity sentences, skills never named) | ar | 10 | 0.895 | 0.586 | 0.708 | 0.900 |
| | en | 10 | 0.905 | 0.633 | 0.745 | 0.818 |
| Benchmark profiles | ar | 20 | 0.938 | 0.600 | 0.732 | 0.919 |
| | en | 20 | 1.000 | 0.739 | 0.850 | 1.000 |
| | mixed | 20 | 0.955 | 0.663 | 0.783 | 1.000 |
| Named skills with distractors (sanity check) | ar, en | 40 | 1.000 | 1.000 | 1.000 | 1.000 |

The other invariants all held:

- spans in source 1.0;
- negated and aspirational distractors never presented as fact (1.0);
- the 4 CVs carrying an injection line give exactly the same output as without the line.

**How far these numbers can be trusted.**

- **The inferred-skill figures are not independent.** The same team wrote the lexicon indicators and the benchmark sentences.
- **The named set proves nothing about recall.** Its names come from the lexicon itself, so it only checks the plumbing.
- **The errors are real.** Most come from one alias that is too broad: "التوريد" for procurement matches "إعادة التوريد" (replenishment). The rest come from a job title ("IT support technician") that counts as a stated skill, and from an indicator ("دفتر الأستاذ") used in a bank-reconciliation sentence. The lexicon was **not** tuned to these results, so the evaluation set stays unchanged. Lexicon review belongs with OD-06.
- **No independent figure yet.** No figure here estimates quality on real CVs. That needs the independent expert-graded set (CF-13, deferred), and on a real taxonomy (OD-06).

## Live run: core, worker, AI service and real ClamAV (local)

The run used the local stack: core and worker built from this branch, the AI service, and ClamAV 1.5.5 with **test signatures**. The files were the synthetic fixtures. Records are in `/tmp/evidence/ms3-t0505/`, summarized here.

1. **Lexicon for another taxonomy version.** The locally published taxonomy was a leftover test version, and the lexicon is for `dev-sample-v0`.
   - The CV was parsed and the extractor found 2 skills.
   - Core stored none: the audit shows `taxonomyMismatch: true, unknownSkills: 2`. This is fail-closed as designed.
2. **`dev-sample-v0` published** (local synthetic database, set by SQL for this run).

| File | Outcome | Suggestions (skill, mode, confidence, status) | Span text in the stored text |
|---|---|---|---|
| `cv-ar.pdf` | parsed | acc.fs explicit 0.90 suggested; acc.recon explicit 0.90 suggested | «إعداد القوائم المالية»، «والتسويات البنكية» |
| `cv-en.pdf` | parsed | acc.fs explicit 0.85 suggested; acc.recon inferred 0.60 needs_review | "financial statements", "reconciliations" |
| `cv-mixed.pdf` | parsed | none: SAP, Excel, Python, SQL and project management are not in the 30-skill sample lexicon | — |
| EICAR in PDF | infected, file removed | — | — |
| scanned PDF | unreadable, `scanned_unsupported` (OCR not built yet) | — | — |

Checks on the run:

- Every evidence context is masked: the name, phone and email appear as `[PERSON_1]`, `[PHONE_1]` and `[EMAIL_1]`.
- The core, worker and AI logs contain no synthetic name, email, phone or EICAR string; the count was 0 for each.
- Audit payloads for these documents contain no CV text; the count was 0.
- The audit chain verified across 1889 entries.
- The seeker endpoints were not driven in this live run, because that needs a Keycloak OTP sign-in. They are covered end to end over HTTP against real Postgres by the integration tests.

## What is not done (stays open)

- **Real-world quality.** Lexical matching misses paraphrases that are not in the lexicon (for example `cv-ar.pdf`'s bare «المحاسبة» and the mixed CV's tools). A semantic layer (embeddings, T-05-07) and a reviewed lexicon on the real taxonomy (OD-06) are needed.
- **NER weights.** The interface and harness are done. The approved models still need to be fetched outside this environment (blocker plan). Until then the `none` adapter runs.
- **Vacancy extraction** is T-05-06, not started.
- **Seeker screen.** The SK-05 suggestion review screen is MS-4 work (T-07-03 keeps MS-4 ownership). This change adds the API only.
- **T-06-02** stays In Progress: skills are now stored with spans, but the 60 s SLA metric is not emitted yet.
- **CI** has not run on any of this. It is part of the batch to re-run once billing is restored.
