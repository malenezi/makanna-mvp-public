-- T-05-01 (ADR-007, doc 04 §6): asynchronous jobs between core-api and the AI service. Core owns the job:
-- it creates the id, dispatches it with that id as the Idempotency-Key, and accepts one signed result.
-- Payloads and results never hold CV text or identifiers; they carry ids, versions and structured output.
-- Platform-scoped: only system jobs and the administrator see the table.

CREATE TABLE core.ai_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN (
    'process_cv', 'extract_vacancy', 'embed_profile', 'embed_vacancy', 'match_vacancy')),
  subject_type text NOT NULL CHECK (subject_type IN ('cv_document', 'vacancy', 'candidate')),
  subject_id uuid NOT NULL,
  -- The establishment a vacancy job concerns, for the audit entry (not a tenant key: platform table).
  context_establishment_id uuid,
  user_id uuid,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'dispatched', 'succeeded', 'failed', 'cancelled')),
  attempts int NOT NULL DEFAULT 0,
  -- SHA-256 of the accepted result body: a repeated delivery is acknowledged, a different one refused.
  result_hash text,
  result jsonb,
  error_code text,
  -- Model, prompt, extractor and scoring versions reported with the result (BR-08, AI-06).
  versions jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  completed_at timestamptz
);
CREATE INDEX ai_jobs_subject ON core.ai_jobs (subject_type, subject_id, created_at DESC);
CREATE INDEX ai_jobs_open ON core.ai_jobs (status) WHERE status IN ('queued', 'dispatched');
ALTER TABLE core.ai_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.ai_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_only ON core.ai_jobs
  USING (core.ctx_is_platform()) WITH CHECK (core.ctx_role() = 'system');
GRANT SELECT, INSERT, UPDATE ON core.ai_jobs TO app_rw;

CREATE FUNCTION core.ai_job_transition_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'queued'     AND NEW.status IN ('dispatched', 'cancelled', 'failed'))
    OR (OLD.status = 'dispatched' AND NEW.status IN ('succeeded', 'failed', 'cancelled', 'queued'))
  ) THEN
    RAISE EXCEPTION 'ai job transition % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ai_job_transition_guard BEFORE UPDATE ON core.ai_jobs
  FOR EACH ROW EXECUTE FUNCTION core.ai_job_transition_guard();
