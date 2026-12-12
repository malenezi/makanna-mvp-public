-- Reverts 0014. Documents already erased or retained keep no file; they are shown as deleted.
DROP TRIGGER cv_erasure_on_withdrawal ON core.consent_records;
DROP FUNCTION core.cv_erasure_on_withdrawal();
UPDATE core.cv_documents SET status = 'deleted' WHERE status IN ('erasure_pending', 'erased', 'retained');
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
  ) THEN
    RAISE EXCEPTION 'cv document transition % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP INDEX core.cv_documents_erasure;
ALTER TABLE core.cv_documents
  DROP COLUMN erasure_requested_at, DROP COLUMN erased_at, DROP COLUMN erasure_attempts,
  DROP COLUMN erasure_last_error, DROP COLUMN retention_hold_reason;
ALTER TABLE core.cv_documents DROP CONSTRAINT cv_documents_status_check;
ALTER TABLE core.cv_documents ADD CONSTRAINT cv_documents_status_check CHECK (status IN (
  'awaiting_upload', 'scan_pending', 'rejected', 'clean', 'infected', 'parsing', 'parsed', 'unreadable',
  'replaced', 'deleted'));
