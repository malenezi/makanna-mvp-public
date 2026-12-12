-- T-03-10 (C1.8, SEC-06, OD-21): invitation-based onboarding and role bindings.
-- No raw contact details are stored: only a hash for duplicate checks and a masked hint for display.
-- Tokens are stored as SHA-256 hashes; the raw token exists only in the delivered message.

CREATE TABLE IF NOT EXISTS core.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid REFERENCES core.establishments (id),
  role text NOT NULL CHECK (role IN ('seeker', 'employer_delegate', 'employer_hr', 'reviewer', 'platform_admin')),
  -- OD-21: who invited (platform or establishment) is recorded either way.
  source text NOT NULL CHECK (source IN ('platform', 'establishment')),
  invited_by uuid NOT NULL,
  invited_by_role text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  contact_hash text NOT NULL,
  contact_hint text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  expires_at timestamptz NOT NULL,
  accepted_by uuid,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (role NOT IN ('employer_delegate', 'employer_hr') OR establishment_id IS NOT NULL),
  CHECK (role NOT IN ('reviewer', 'platform_admin') OR (establishment_id IS NULL AND source = 'platform')),
  CHECK (role <> 'seeker' OR (source = 'establishment') = (establishment_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS invitations_establishment_idx ON core.invitations (establishment_id, created_at);
CALL core.apply_tenant_policy('core.invitations');
GRANT SELECT, INSERT, UPDATE ON core.invitations TO app_rw;

-- Role bindings: the platform's record of who holds which role, granted only through an invitation
-- (or an administrator). The identity provider is synchronized from here through the identity port.
CREATE TABLE IF NOT EXISTS core.role_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role text NOT NULL,
  establishment_id uuid REFERENCES core.establishments (id),
  invitation_id uuid REFERENCES core.invitations (id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS role_bindings_active_key
  ON core.role_bindings (user_id, role, coalesce(establishment_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE revoked_at IS NULL;
CALL core.apply_tenant_policy('core.role_bindings');
GRANT SELECT, INSERT, UPDATE ON core.role_bindings TO app_rw;

-- Token operations run before the invitee has a role, so they cannot rely on a tenant context.
-- They run as definer, look up a single row by token hash, and restore the caller's context afterwards,
-- so no platform-wide access leaks into the rest of the caller's transaction.
CREATE OR REPLACE FUNCTION core.invitation_preview(p_token_hash text)
RETURNS TABLE (role text, establishment_name_ar text, establishment_name_en text, state text, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE prev text := coalesce(current_setting('app.role', true), '');
BEGIN
  PERFORM set_config('app.role', 'system', true);
  RETURN QUERY
    SELECT i.role, e.name_ar, e.name_en,
      CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END,
      i.expires_at
    FROM core.invitations i LEFT JOIN core.establishments e ON e.id = i.establishment_id
    WHERE i.token_hash = p_token_hash;
  PERFORM set_config('app.role', prev, true);
END $$;

-- Acceptance (SH-05): single use, not expired, not revoked; binds the role to the signed-in user atomically.
CREATE OR REPLACE FUNCTION core.accept_invitation(p_token_hash text, p_user uuid)
RETURNS TABLE (outcome text, invitation_id uuid, role text, establishment_id uuid, source text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE i core.invitations; prev text := coalesce(current_setting('app.role', true), ''); res text;
BEGIN
  PERFORM set_config('app.role', 'system', true);
  SELECT * INTO i FROM core.invitations WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND THEN res := 'invalid';
  ELSIF i.status = 'accepted' THEN res := 'used';
  ELSIF i.status = 'revoked' THEN res := 'revoked';
  ELSIF i.expires_at <= now() THEN res := 'expired';
  ELSE
    UPDATE core.invitations SET status = 'accepted', accepted_by = p_user, accepted_at = now() WHERE id = i.id;
    -- A seeker invited by an establishment is a platform seeker; the establishment is only the source (OD-21).
    INSERT INTO core.role_bindings (user_id, role, establishment_id, invitation_id)
      VALUES (p_user, i.role, CASE WHEN i.role = 'seeker' THEN NULL ELSE i.establishment_id END, i.id)
      ON CONFLICT DO NOTHING;
    res := 'accepted';
  END IF;
  PERFORM set_config('app.role', prev, true);
  RETURN QUERY SELECT res, i.id, i.role, i.establishment_id, i.source;
END $$;

REVOKE ALL ON FUNCTION core.invitation_preview(text), core.accept_invitation(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.invitation_preview(text), core.accept_invitation(text, uuid) TO app_rw;
