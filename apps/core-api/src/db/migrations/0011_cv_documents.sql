-- T-04-08 (C2.2, C2.7, BR-05, ADR-015): CV documents. The file goes straight to quarantine through a
-- presigned upload; nothing parses it before the malware scan (A01, increment 3). Person-scoped.

CREATE TABLE core.cv_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES core.candidate_profiles (user_id),
  -- Storage key carries no personal data (quarantine/cv/<id>).
  object_key text NOT NULL UNIQUE,
  content_type text NOT NULL CHECK (content_type IN (
    'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  declared_bytes int NOT NULL CHECK (declared_bytes > 0),
  stored_bytes int,
  status text NOT NULL DEFAULT 'awaiting_upload' CHECK (status IN (
    'awaiting_upload', 'scan_pending', 'rejected', 'clean', 'infected', 'parsing', 'parsed', 'unreadable',
    'replaced', 'deleted')),
  -- Machine reason for rejected / infected / unreadable (shown to the seeker as plain copy, SK-04).
  status_reason text,
  upload_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cv_documents_user ON core.cv_documents (user_id, created_at DESC);
CALL core.apply_person_policy('core.cv_documents');
GRANT SELECT, INSERT, UPDATE ON core.cv_documents TO app_rw;

CREATE FUNCTION core.cv_transition_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'awaiting_upload' AND NEW.status IN ('scan_pending', 'rejected', 'deleted'))
    OR (OLD.status = 'scan_pending'    AND NEW.status IN ('clean', 'infected', 'deleted', 'replaced'))
    OR (OLD.status = 'clean'           AND NEW.status IN ('parsing', 'deleted', 'replaced'))
    OR (OLD.status = 'parsing'         AND NEW.status IN ('parsed', 'unreadable', 'deleted', 'replaced'))
    OR (OLD.status = 'parsed'          AND NEW.status IN ('deleted', 'replaced'))
    OR (OLD.status IN ('rejected', 'infected', 'unreadable') AND NEW.status = 'deleted')
    OR (OLD.status = 'replaced'        AND NEW.status = 'deleted')
  ) THEN
    RAISE EXCEPTION 'cv document transition % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER cv_transition_guard BEFORE UPDATE ON core.cv_documents
  FOR EACH ROW EXECUTE FUNCTION core.cv_transition_guard();
