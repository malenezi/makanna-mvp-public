-- T-03-07 (ADR-005, C1.5): tenant context per transaction and the standard row-level security policy.
-- The API sets app.user_id, app.role and app.establishment_id with SET LOCAL semantics (set_config(..., true)).
-- Missing context means no rows: workers must set context explicitly or they see and write nothing.

CREATE OR REPLACE FUNCTION core.ctx_role() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.role', true), '') $$;
CREATE OR REPLACE FUNCTION core.ctx_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION core.ctx_establishment_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.establishment_id', true), '')::uuid $$;
-- Platform-wide access is explicit and limited to the administrator and system jobs.
CREATE OR REPLACE FUNCTION core.ctx_is_platform() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT coalesce(core.ctx_role() IN ('platform_admin', 'system'), false) $$;
GRANT EXECUTE ON FUNCTION core.ctx_role(), core.ctx_user_id(), core.ctx_establishment_id(), core.ctx_is_platform() TO app_rw;

-- Standard tenant policy. Every migration that creates a tenant table calls this (template, T-03-07).
CREATE OR REPLACE PROCEDURE core.apply_tenant_policy(tbl regclass, col text DEFAULT 'establishment_id')
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', tbl);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %s', tbl);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON %s USING (%I = core.ctx_establishment_id() OR core.ctx_is_platform()) '
    'WITH CHECK (%I = core.ctx_establishment_id() OR core.ctx_is_platform())', tbl, col, col);
END $$;

-- M02 establishments: the tenant itself. Registration and activation flows arrive with T-04-05.
CREATE TABLE IF NOT EXISTS core.establishments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'rejected')),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CALL core.apply_tenant_policy('core.establishments', 'id');
GRANT SELECT, INSERT, UPDATE ON core.establishments TO app_rw;
