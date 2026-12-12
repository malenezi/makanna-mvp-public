-- T-05-07 (A04, C4.1): one vector per reference skill, per taxonomy version and model. Inputs are the
-- published Arabic and English skill labels only (no personal data). The matcher uses them for semantic
-- skill similarity (a related skill counts partly, ADR-012); the profile and vacancy vectors (0017) serve
-- recall. M06 owns the vectors; M05 owns the labels (doc 05 lists skill vectors under M05: the vectors
-- sit with the other embeddings so that M06 does not query another module's tables).
--
-- Platform reference data: every application role may read it; only system jobs write it. Vectors of a
-- retired version are kept, because an administrator may publish that version again (rollback).

ALTER TABLE core.ai_jobs DROP CONSTRAINT ai_jobs_type_check;
ALTER TABLE core.ai_jobs ADD CONSTRAINT ai_jobs_type_check CHECK (type IN (
  'process_cv', 'extract_vacancy', 'embed_profile', 'embed_vacancy', 'embed_skills', 'match_vacancy'));
ALTER TABLE core.ai_jobs DROP CONSTRAINT ai_jobs_subject_type_check;
ALTER TABLE core.ai_jobs ADD CONSTRAINT ai_jobs_subject_type_check CHECK (subject_type IN (
  'cv_document', 'vacancy', 'candidate', 'taxonomy_version'));

CREATE TABLE core.skill_embeddings (
  taxonomy_version text NOT NULL,
  skill_code text NOT NULL,
  model text NOT NULL,
  model_version text NOT NULL,
  provider text NOT NULL,
  input_format text NOT NULL,
  input_hash text NOT NULL CHECK (input_hash ~ '^[0-9a-f]{64}$'),
  embedding vector(1024) NOT NULL,
  job_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (taxonomy_version, skill_code, model, model_version)
);
ALTER TABLE core.skill_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.skill_embeddings FORCE ROW LEVEL SECURITY;
CREATE POLICY read_all ON core.skill_embeddings FOR SELECT USING (true);
CREATE POLICY system_writes ON core.skill_embeddings FOR ALL
  USING (core.ctx_role() = 'system') WITH CHECK (core.ctx_role() = 'system');
GRANT SELECT, INSERT, UPDATE ON core.skill_embeddings TO app_rw;
GRANT SELECT ON core.skill_embeddings TO app_reporting;
CREATE INDEX skill_embeddings_hnsw ON core.skill_embeddings
  USING hnsw (embedding vector_cosine_ops);
