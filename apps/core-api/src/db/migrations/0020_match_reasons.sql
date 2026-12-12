-- T-05-09 (A06): reasons per match result (C4.2, AI-05, AI-08, ADR-012).
-- `reasons` holds the AI service's reason codes, parameters and template text in Arabic and English
-- after core re-checked their grounding. `released_skills` is the confirmed skill set released for
-- that candidate, and `required_skills` / `preferred_skills` the vacancy's asks at release: the
-- evidence the grounding check reads. Same RLS as the tables they extend (platform only).
-- The check is NOT VALID: it holds for every row written from now on, while results scored before
-- reasons existed (T-05-08 runs) keep no reasons and are replaced by the vacancy's next run.

ALTER TABLE core.match_runs
  ADD COLUMN required_skills text[],
  ADD COLUMN preferred_skills text[],
  ADD COLUMN explanation_version text;

ALTER TABLE core.match_results
  ADD COLUMN released_skills text[],
  ADD COLUMN reasons jsonb,
  ADD CONSTRAINT match_results_scored_have_reasons
    CHECK (status <> 'scored' OR (reasons IS NOT NULL AND jsonb_array_length(reasons) >= 3)) NOT VALID;
