DROP TABLE IF EXISTS core.skill_embeddings;
DELETE FROM core.ai_jobs WHERE type = 'embed_skills';
ALTER TABLE core.ai_jobs DROP CONSTRAINT ai_jobs_type_check;
ALTER TABLE core.ai_jobs ADD CONSTRAINT ai_jobs_type_check CHECK (type IN (
  'process_cv', 'extract_vacancy', 'embed_profile', 'embed_vacancy', 'match_vacancy'));
ALTER TABLE core.ai_jobs DROP CONSTRAINT ai_jobs_subject_type_check;
ALTER TABLE core.ai_jobs ADD CONSTRAINT ai_jobs_subject_type_check CHECK (subject_type IN (
  'cv_document', 'vacancy', 'candidate'));
