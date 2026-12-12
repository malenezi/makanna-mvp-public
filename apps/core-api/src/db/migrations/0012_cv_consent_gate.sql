-- Increment 2 review (BR-05, C2.7, C7.2): the database itself refuses to start processing a CV unless the
-- owner's cv_processing consent is standing at that moment. The malware scan is a security step on the
-- quarantined object and stays allowed; parsing (A03) and anything after it is processing and needs consent.
-- The check runs in the caller's row-level-security context: a context that cannot see the owner's consent
-- records (wrong user, no context) counts as "not granted", so the safe default is refusal.

CREATE FUNCTION core.consent_allows(p_user uuid, p_purpose text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT action = 'granted' FROM core.consent_state
                   WHERE user_id = p_user AND purpose_code = p_purpose), false)
$$;
GRANT EXECUTE ON FUNCTION core.consent_allows(uuid, text) TO app_rw;

CREATE FUNCTION core.cv_consent_gate() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('parsing', 'parsed')
     AND NOT core.consent_allows(NEW.user_id, 'cv_processing') THEN
    RAISE EXCEPTION 'cv processing needs a standing cv_processing consent'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
-- Named to fire after cv_transition_guard (triggers fire in name order), so an illegal jump reports first.
CREATE TRIGGER cv_transition_guard_z_consent BEFORE UPDATE ON core.cv_documents
  FOR EACH ROW EXECUTE FUNCTION core.cv_consent_gate();
