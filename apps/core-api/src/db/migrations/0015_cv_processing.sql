-- T-06-02 slice A (C2.4, BR-05, BR-08): CV processing between core and the AI service. Expand only.
-- The AI job that is processing a document, how many attempts were made, and what came back. Quality and
-- provenance hold counts, versions and a file hash, never CV text or identifiers. The text itself goes to
-- object storage under derived/cv/<id>/ (removed by CV erasure).
ALTER TABLE core.cv_documents
  ADD COLUMN processing_job_id uuid,
  ADD COLUMN processing_attempts int NOT NULL DEFAULT 0,
  ADD COLUMN processing_error text,
  ADD COLUMN extraction_quality jsonb,
  ADD COLUMN extraction_provenance jsonb,
  ADD COLUMN processed_at timestamptz;
CREATE INDEX cv_documents_processing ON core.cv_documents (status, processing_attempts)
  WHERE status = 'scan_pending';
