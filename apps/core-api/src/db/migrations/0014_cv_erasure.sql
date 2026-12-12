-- CV erasure on withdrawal of the cv_processing consent. Proposed product policy (Prof. Mamdouh, 11 Dec
-- 2026), pending formal legal validation at Gate 1; not an approved Client or legal requirement.
--
-- In the same transaction as the withdrawal record (so nothing can slip between them):
--   * every CV document that may still hold a file or derived data moves to `erasure_pending`, which no
--     API returns and no processing step accepts (access restricted at once);
--   * CV-derived skill data is removed: extracted skills are deleted; skills the seeker edited keep the
--     seeker's own entry but lose the CV evidence span and confidence;
--   * cached API responses about the seeker's CVs (Idempotency-Key replays) are dropped.
-- The application then deletes the stored objects, cancels queued AI jobs and records the outcome
-- (`erased`), retrying safely while anything fails. A documented legal retention obligation
-- (`retention_hold_reason`) stops deletion and leaves the document `retained`, access restricted.
-- Only minimal metadata stays: id, owner, format, size, timestamps and the erasure status.

ALTER TABLE core.cv_documents DROP CONSTRAINT cv_documents_status_check;
ALTER TABLE core.cv_documents ADD CONSTRAINT cv_documents_status_check CHECK (status IN (
  'awaiting_upload', 'scan_pending', 'rejected', 'clean', 'infected', 'parsing', 'parsed', 'unreadable',
  'replaced', 'deleted', 'erasure_pending', 'erased', 'retained'));
ALTER TABLE core.cv_documents
  ADD COLUMN erasure_requested_at timestamptz,
  ADD COLUMN erased_at timestamptz,
  ADD COLUMN erasure_attempts int NOT NULL DEFAULT 0,
  -- A stable code only (for example STORAGE_UNAVAILABLE), never a message that could carry content.
  ADD COLUMN erasure_last_error text CHECK (erasure_last_error IS NULL OR erasure_last_error ~ '^[A-Z_]{3,40}$'),
  -- Set only for a documented legal or regulatory retention obligation; none is defined today (OD-08).
  ADD COLUMN retention_hold_reason text;
CREATE INDEX cv_documents_erasure ON core.cv_documents (status) WHERE status = 'erasure_pending';

CREATE OR REPLACE FUNCTION core.cv_transition_guard() RETURNS trigger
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
    -- Erasure: from any state that may still hold a file or derived data; then erased or retained.
    OR (OLD.status IN ('awaiting_upload', 'scan_pending', 'clean', 'parsing', 'parsed', 'rejected',
                       'infected', 'unreadable') AND NEW.status = 'erasure_pending')
    OR (OLD.status = 'erasure_pending' AND NEW.status IN ('erased', 'retained'))
  ) THEN
    RAISE EXCEPTION 'cv document transition % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE FUNCTION core.cv_erasure_on_withdrawal() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.action = 'withdrawn' AND NEW.purpose_code = 'cv_processing' THEN
    UPDATE core.cv_documents
      SET status = 'erasure_pending', erasure_requested_at = now()
      WHERE user_id = NEW.user_id AND status IN ('awaiting_upload', 'scan_pending', 'clean', 'parsing',
        'parsed', 'rejected', 'infected', 'unreadable');
    DELETE FROM core.candidate_skills WHERE user_id = NEW.user_id AND source = 'extracted';
    UPDATE core.candidate_skills SET source_span = NULL, confidence = NULL
      WHERE user_id = NEW.user_id AND source = 'edited'
        AND (source_span IS NOT NULL OR confidence IS NOT NULL);
    DELETE FROM core.idempotency_keys WHERE user_id = NEW.user_id AND path LIKE '/api/v1/me/cv%';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cv_erasure_on_withdrawal AFTER INSERT ON core.consent_records
  FOR EACH ROW EXECUTE FUNCTION core.cv_erasure_on_withdrawal();
