-- MS-0 foundation (T-01-05). Synthetic data only. No secrets: role passwords are set by the platform, not here.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS ref;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS reporting;
CREATE SCHEMA IF NOT EXISTS outbox;

DO $$ BEGIN
  -- Roles per T-01-07. The migration runs as the owner; login users are granted these roles by the platform.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN CREATE ROLE app_rw NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_audit_writer') THEN CREATE ROLE app_audit_writer NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_reporting') THEN CREATE ROLE app_reporting NOLOGIN; END IF;
END $$;

CREATE TABLE IF NOT EXISTS audit.events (
  id bigserial PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  establishment_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS outbox.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

GRANT USAGE ON SCHEMA core, ref, outbox TO app_rw;
GRANT SELECT, INSERT, UPDATE ON outbox.messages TO app_rw;
-- BR-08: audit is append-only. Only app_audit_writer may insert; nobody but the owner may change rows.
GRANT USAGE ON SCHEMA audit TO app_audit_writer, app_reporting;
GRANT INSERT ON audit.events TO app_audit_writer;
GRANT USAGE ON SEQUENCE audit.events_id_seq TO app_audit_writer;
REVOKE UPDATE, DELETE, TRUNCATE ON audit.events FROM PUBLIC, app_rw, app_audit_writer;
GRANT USAGE ON SCHEMA reporting, ref TO app_reporting;
GRANT SELECT ON audit.events TO app_reporting;
