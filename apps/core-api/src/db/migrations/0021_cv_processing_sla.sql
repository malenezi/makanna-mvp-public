-- T-06-02 (C2.4): CV processing SLA metric. `uploaded_at` marks the moment the file is in storage and
-- waiting for the scan (the SLA clock starts there); `processing_ms` is the time to a final outcome
-- (parsed, unreadable, infected or stopped). Durations only, no content.
ALTER TABLE core.cv_documents
  ADD COLUMN uploaded_at timestamptz,
  ADD COLUMN processing_ms int CHECK (processing_ms IS NULL OR processing_ms >= 0);
