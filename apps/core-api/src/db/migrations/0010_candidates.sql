-- T-04-07 / T-04-09 (C2.1, C2.5, N9): seeker profile, encrypted identifiers and skills with provenance.
-- Every table belongs to one person: row-level security shows a row to its owner (and to platform jobs).
-- No protected attribute (gender, age, nationality, marital status) has a column anywhere.

CREATE PROCEDURE core.apply_person_policy(tbl regclass)
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', tbl);
  EXECUTE format('DROP POLICY IF EXISTS own_person ON %s', tbl);
  EXECUTE format(
    'CREATE POLICY own_person ON %s USING (user_id = core.ctx_user_id() OR core.ctx_is_platform()) '
    'WITH CHECK (user_id = core.ctx_user_id())', tbl);
END $$;

-- Identifiers are sealed by the application (AES-256-GCM, key id inside the value); never joined into
-- AI payloads; never logged. The phone number stays in the identity provider.
CREATE TABLE core.person_identity (
  user_id uuid PRIMARY KEY,
  full_name_enc bytea,
  email_enc bytea,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CALL core.apply_person_policy('core.person_identity');
GRANT SELECT, INSERT, UPDATE ON core.person_identity TO app_rw;

CREATE TABLE core.candidate_profiles (
  user_id uuid PRIMARY KEY,
  city text,
  preferred_cities text[] NOT NULL DEFAULT '{}',
  preferred_contract_types text[] NOT NULL DEFAULT '{}',
  languages jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(languages) = 'array'),
  -- Set by «تأكيد المهارات» (J-SK-1 step 8); cleared when the skills change.
  skills_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CALL core.apply_person_policy('core.candidate_profiles');
GRANT SELECT, INSERT, UPDATE ON core.candidate_profiles TO app_rw;

CREATE TABLE core.candidate_experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES core.candidate_profiles (user_id),
  title text NOT NULL,
  employer_name text,
  start_month date NOT NULL,
  end_month date,
  is_current boolean NOT NULL DEFAULT false,
  description text,
  CHECK (end_month IS NULL OR end_month >= start_month),
  CHECK (NOT (is_current AND end_month IS NOT NULL))
);
CREATE INDEX candidate_experiences_user ON core.candidate_experiences (user_id);
CALL core.apply_person_policy('core.candidate_experiences');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.candidate_experiences TO app_rw;

CREATE TABLE core.candidate_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES core.candidate_profiles (user_id),
  level text NOT NULL,
  field text,
  institution text,
  year int CHECK (year IS NULL OR year BETWEEN 1950 AND 2100)
);
CREATE INDEX candidate_qualifications_user ON core.candidate_qualifications (user_id);
CALL core.apply_person_policy('core.candidate_qualifications');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.candidate_qualifications TO app_rw;

-- C2.5: skills keep their provenance. Extracted skills (A03, increment 3) carry the CV span and confidence.
CREATE TABLE core.candidate_skills (
  user_id uuid NOT NULL REFERENCES core.candidate_profiles (user_id),
  skill_code text NOT NULL,
  source text NOT NULL CHECK (source IN ('extracted', 'self_added', 'edited')),
  source_span text,
  confidence numeric(4,3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  taxonomy_version text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, skill_code)
);
CALL core.apply_person_policy('core.candidate_skills');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.candidate_skills TO app_rw;
