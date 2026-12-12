-- T-05-07 (A04, C4.1, C7.2): one vector per seeker profile and per vacancy, with the model that made it.
-- Inputs are reference-data labels (confirmed skills, the vacancy's occupation) and the masked vacancy
-- title; never CV text, profile free text or identifiers. Vectors are derived personal data: a seeker's
-- vector exists only while matching consent is granted and is purged on withdrawal (C7.2, BR-05).
--
-- Dimension: 1024, the size of both Gate 1 candidates (Qwen3-Embedding-0.6B and BGE-M3) and of the
-- development stand-in. OD-05 picks the model; a model of another size needs a migration. Several models
-- may coexist (re-embedding before a switch): rows are keyed by model and revision, and every query
-- filters on them. HNSW with cosine distance, the measure the matcher uses (ADR-012).

CREATE TABLE core.candidate_embeddings (
  user_id uuid NOT NULL REFERENCES core.candidate_profiles (user_id),
  model text NOT NULL,
  model_version text NOT NULL,
  provider text NOT NULL,
  input_format text NOT NULL,
  input_hash text NOT NULL CHECK (input_hash ~ '^[0-9a-f]{64}$'),
  embedding vector(1024) NOT NULL,
  job_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, model, model_version)
);
CALL core.apply_person_policy('core.candidate_embeddings');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.candidate_embeddings TO app_rw;
CREATE INDEX candidate_embeddings_hnsw ON core.candidate_embeddings
  USING hnsw (embedding vector_cosine_ops);

CREATE TABLE core.vacancy_embeddings (
  vacancy_id uuid NOT NULL REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  model text NOT NULL,
  model_version text NOT NULL,
  provider text NOT NULL,
  input_format text NOT NULL,
  input_hash text NOT NULL CHECK (input_hash ~ '^[0-9a-f]{64}$'),
  embedding vector(1024) NOT NULL,
  job_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vacancy_id, model, model_version)
);
CALL core.apply_tenant_policy('core.vacancy_embeddings');
GRANT SELECT, INSERT, UPDATE, DELETE ON core.vacancy_embeddings TO app_rw;
CREATE INDEX vacancy_embeddings_hnsw ON core.vacancy_embeddings
  USING hnsw (embedding vector_cosine_ops);
