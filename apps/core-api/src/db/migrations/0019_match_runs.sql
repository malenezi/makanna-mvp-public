-- T-05-08 (A05, C4.1, C4.2, BR-02, BR-03, BR-07, AI-06): match runs and their scored results.
--
-- scoring_configs: versioned, provisional weights and parameters (design §5; OD-07, OD-12). A run
-- records the version it used; a new version never changes an earlier run's results.
-- matching_pool: seekers whose matching consent stands now and whose skills are confirmed (BR-05).
-- match_runs / match_results: platform-only until review assignments (T-06-04) give reviewers their
-- vacancies; employers never read them (BR-01). Results carry a pseudonymous ref for the AI service;
-- the person id stays in core. Filters are recorded per candidate and per run (BR-07). No status here
-- rejects anyone (BR-02): `below_threshold` is a label for the reviewer.

CREATE TABLE core.scoring_configs (
  version text PRIMARY KEY,
  weights jsonb NOT NULL,
  related_skill_threshold numeric NOT NULL CHECK (related_skill_threshold BETWEEN 0 AND 1),
  related_skill_credit numeric NOT NULL CHECK (related_skill_credit BETWEEN 0 AND 1),
  below_threshold numeric NOT NULL CHECK (below_threshold BETWEEN 0 AND 1),
  recall_size int NOT NULL CHECK (recall_size BETWEEN 1 AND 1000),
  -- Per eligibility check: 'flag' (evaluated and shown) or 'exclude' (removed before recall, logged).
  filters jsonb NOT NULL,
  provisional boolean NOT NULL DEFAULT true,
  status text NOT NULL CHECK (status IN ('active', 'retired')),
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX scoring_configs_one_active ON core.scoring_configs ((true)) WHERE status = 'active';
ALTER TABLE core.scoring_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.scoring_configs FORCE ROW LEVEL SECURITY;
CREATE POLICY read_all ON core.scoring_configs FOR SELECT USING (true);
CREATE POLICY platform_writes ON core.scoring_configs FOR ALL
  USING (core.ctx_is_platform()) WITH CHECK (core.ctx_is_platform());
GRANT SELECT, INSERT, UPDATE ON core.scoring_configs TO app_rw;

INSERT INTO core.scoring_configs (version, weights, related_skill_threshold, related_skill_credit,
  below_threshold, recall_size, filters, provisional, status, note)
VALUES ('scoring-v0-provisional',
  '{"requiredCoverage":0.35,"preferredCoverage":0.15,"semanticSimilarity":0.25,"experienceRelevance":0.15,"qualificationsLanguages":0.10}',
  0.85, 0.5, 0.40, 200,
  '{"location":"flag","experience":"flag","qualification":"flag"}',
  true, 'active',
  'Provisional (increment-3 design §5): not calibrated, orders the reviewer queue only; Client decides (AI-06, OD-07, OD-12).');

CREATE VIEW core.matching_pool WITH (security_invoker = true) AS
  SELECT p.user_id FROM core.candidate_profiles p
  JOIN core.consent_state s ON s.user_id = p.user_id AND s.purpose_code = 'matching' AND s.action = 'granted'
  WHERE p.skills_confirmed_at IS NOT NULL;
GRANT SELECT ON core.matching_pool TO app_rw;

CREATE TABLE core.match_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vacancy_id uuid NOT NULL REFERENCES core.vacancies (id),
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  vacancy_version int NOT NULL,
  job_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested', 'released', 'scored', 'failed', 'superseded')),
  scoring_config_version text NOT NULL REFERENCES core.scoring_configs (version),
  embedding_model text,
  embedding_model_version text,
  scorer_version text,
  -- SHA-256 of the released input as core sent it, and the AI service's hash of what it scored.
  release_hash text,
  scored_input_hash text,
  pool_size int,
  -- {check: {mode, failed}} for every eligibility check, plus excluded and stale counts (BR-07).
  filter_log jsonb,
  recalled int,
  scored int,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  completed_at timestamptz
);
CREATE INDEX match_runs_vacancy ON core.match_runs (vacancy_id, created_at DESC);

CREATE TABLE core.match_results (
  run_id uuid NOT NULL REFERENCES core.match_runs (id) ON DELETE CASCADE,
  establishment_id uuid NOT NULL REFERENCES core.establishments (id),
  user_id uuid NOT NULL,
  candidate_ref text NOT NULL,
  similarity real NOT NULL,
  filters jsonb NOT NULL,
  status text NOT NULL DEFAULT 'recalled' CHECK (status IN ('recalled', 'scored', 'consent_withdrawn')),
  rank_system int,
  composite numeric,
  components jsonb,
  evidence jsonb,
  below_threshold boolean,
  PRIMARY KEY (run_id, user_id),
  UNIQUE (run_id, candidate_ref)
);
CREATE INDEX match_results_user ON core.match_results (user_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['core.match_runs', 'core.match_results'] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY platform_only ON %s USING (core.ctx_is_platform()) '
      'WITH CHECK (core.ctx_role() = ''system'')', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO app_rw', t);
  END LOOP;
END $$;
