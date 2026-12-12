-- T-03-05: an invitation can be accepted only by the account that owns the invited contact.
-- p_contacts holds the contact hashes of the signed-in account (from the identity provider);
-- NULL means the provider cannot tell (development without Keycloak) and skips the check.
-- A mismatch is reported before the invitation's state, so a forwarded link reveals nothing.

DROP FUNCTION core.accept_invitation(text, uuid);

CREATE FUNCTION core.accept_invitation(p_token_hash text, p_user uuid, p_contacts text[])
RETURNS TABLE (outcome text, invitation_id uuid, role text, establishment_id uuid, source text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE i core.invitations; prev text := coalesce(current_setting('app.role', true), ''); res text;
BEGIN
  PERFORM set_config('app.role', 'system', true);
  SELECT * INTO i FROM core.invitations WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND THEN res := 'invalid';
  ELSIF p_contacts IS NOT NULL AND NOT (i.contact_hash = ANY (p_contacts)) THEN res := 'mismatch';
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
REVOKE ALL ON FUNCTION core.accept_invitation(text, uuid, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.accept_invitation(text, uuid, text[]) TO app_rw;
