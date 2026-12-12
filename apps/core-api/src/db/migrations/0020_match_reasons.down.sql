ALTER TABLE core.match_results
  DROP CONSTRAINT IF EXISTS match_results_scored_have_reasons,
  DROP COLUMN IF EXISTS reasons,
  DROP COLUMN IF EXISTS released_skills;
ALTER TABLE core.match_runs
  DROP COLUMN IF EXISTS explanation_version,
  DROP COLUMN IF EXISTS preferred_skills,
  DROP COLUMN IF EXISTS required_skills;
