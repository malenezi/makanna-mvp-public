-- T-04-10 / T-04-11 (C3.2–C3.7, BR-06): vacancies M04. One vacancy file per need: structured fields,
-- lifecycle draft → published → paused → closed, classification and skills confirmed by the employer.
-- No sector column: sector for reporting is the establishment's economic activity (doc 04, TR §77).

CREATE TABLE core.vacancies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  created_by uuid NOT NULL,
  -- OD-15 / doc 19: HR officers work on vacancies assigned to them (scope is configuration).
  assigned_to uuid,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  city text,
  contract_type text,
  experience_min int CHECK (experience_min IS NULL OR experience_min BETWEEN 0 AND 50),
  experience_max int CHECK (experience_max IS NULL OR experience_max BETWEEN 0 AND 50),
  qualification_level text,
  qualification_field text,
  -- [{ "code": "ar", "level": "fluent" }]
  languages jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(languages) = 'array'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'closed')),
  close_reason text,
  -- Set by «تأكيد التصنيف والمهارات»; cleared by any change to skills, classification or description (C3.5).
  confirmed_at timestamptz,
  confirmed_by uuid,
  published_at timestamptz,
  closed_at timestamptz,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (experience_min IS NULL OR experience_max IS NULL OR experience_min <= experience_max)
);
CREATE INDEX vacancies_establishment ON core.vacancies (establishment_id, status, updated_at DESC);
CALL core.apply_tenant_policy('core.vacancies');
GRANT SELECT, INSERT, UPDATE ON core.vacancies TO app_rw;

-- Classification card (C3.6): occupation suggested by the system, confirmed by the employer; never derived
-- from the establishment's activity. Codes refer to the reference version current at classification.
CREATE TABLE core.vacancy_classifications (
  vacancy_id uuid PRIMARY KEY REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  occupation_code text,
  suggested_occupation_code text,
  job_family_code text,
  taxonomy_version text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CALL core.apply_tenant_policy('core.vacancy_classifications');
GRANT SELECT, INSERT, UPDATE ON core.vacancy_classifications TO app_rw;

-- Skills with importance and provenance (extracted by A03 later, or added by the employer).
CREATE TABLE core.vacancy_skills (
  vacancy_id uuid NOT NULL REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  skill_code text NOT NULL,
  importance text NOT NULL CHECK (importance IN ('required', 'preferred')),
  source text NOT NULL CHECK (source IN ('extracted', 'added')),
  -- Evidence span from the description for extracted skills (C3.5).
  evidence text,
  PRIMARY KEY (vacancy_id, skill_code)
);
CALL core.apply_tenant_policy('core.vacancy_skills');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.vacancy_skills TO app_rw;

-- Status history for reporting (M11) and the vacancy file timeline.
CREATE TABLE core.vacancy_status_history (
  id bigserial PRIMARY KEY,
  vacancy_id uuid NOT NULL REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  from_status text,
  to_status text NOT NULL,
  reason text,
  actor_id uuid,
  actor_role text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vacancy_status_history_vacancy ON core.vacancy_status_history (vacancy_id, occurred_at);
CALL core.apply_tenant_policy('core.vacancy_status_history');
GRANT SELECT, INSERT ON core.vacancy_status_history TO app_rw;
GRANT USAGE ON SEQUENCE core.vacancy_status_history_id_seq TO app_rw;

-- Second line of defence for the lifecycle (C3.3): unlisted transitions fail even for direct SQL, and a
-- vacancy is published or resumed only when its establishment is active and it is confirmed (BR-06, C3.5).
CREATE FUNCTION core.vacancy_transition_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE est_status text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
         (OLD.status = 'draft'     AND NEW.status = 'published')
      OR (OLD.status = 'published' AND NEW.status IN ('paused', 'closed'))
      OR (OLD.status = 'paused'    AND NEW.status IN ('published', 'closed'))
    ) THEN
      RAISE EXCEPTION 'vacancy transition % -> % is not allowed', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'published' THEN
      SELECT status INTO est_status FROM core.establishments WHERE id = NEW.establishment_id;
      IF est_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'vacancy cannot be published: establishment is %', coalesce(est_status, 'unknown')
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.confirmed_at IS NULL THEN
        RAISE EXCEPTION 'vacancy cannot be published before classification and skills are confirmed'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  IF NEW.establishment_id IS DISTINCT FROM OLD.establishment_id THEN
    RAISE EXCEPTION 'a vacancy cannot move between establishments' USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER vacancy_transition_guard BEFORE UPDATE ON core.vacancies
  FOR EACH ROW EXECUTE FUNCTION core.vacancy_transition_guard();
