-- Reverts 0021.
ALTER TABLE core.cv_documents
  DROP COLUMN uploaded_at,
  DROP COLUMN processing_ms;
