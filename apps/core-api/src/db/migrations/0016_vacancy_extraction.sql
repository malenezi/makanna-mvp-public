-- T-05-06 (AI-03, C3.5, C3.6): extraction suggestions for a vacancy. One row per vacancy holds the current
-- request and, once the AI service delivers them, the validated suggestions (skill codes, importance,
-- evidence spans with masked context, occupation suggestions with reason codes). Suggestions are never
-- decisions: the employer adds skills and chooses the occupation through the existing vacancy commands.
-- `source_hash` is the hash of the title and description released to the AI service: suggestions are
-- refused if the text changed before they arrived, and shown as outdated if it changed afterwards.

CREATE TABLE core.vacancy_extractions (
  vacancy_id uuid PRIMARY KEY REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  job_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('requested', 'completed', 'failed')),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  vacancy_version int NOT NULL,
  suggestions jsonb CHECK (suggestions IS NULL OR jsonb_typeof(suggestions) = 'object'),
  taxonomy_version text,
  error_code text,
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CALL core.apply_tenant_policy('core.vacancy_extractions');
GRANT SELECT, INSERT, UPDATE ON core.vacancy_extractions TO app_rw;
