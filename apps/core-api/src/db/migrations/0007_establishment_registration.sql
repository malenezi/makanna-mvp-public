-- T-04-05 (C3.1, C1.7, BR-06): establishment registration and activation. The administrator creates the
-- establishment (draft) and invites its delegate (J-EM-1); the delegate completes the registration and
-- submits it; the administrator activates, rejects or suspends with a reason. Transitions are enforced in
-- the domain (data-driven table) and again here, so no path skips the state machine.

ALTER TABLE core.establishments DROP CONSTRAINT IF EXISTS establishments_status_check;
ALTER TABLE core.establishments
  ADD CONSTRAINT establishments_status_check
    CHECK (status IN ('draft', 'pending', 'active', 'suspended', 'rejected')),
  -- Commercial registration number: format-checked only, never verified (EM-01; EstablishmentRegistryPort is a stub).
  ADD COLUMN cr_number text CHECK (cr_number IS NULL OR cr_number ~ '^[0-9]{10}$'),
  -- Code from the published reference version at the time of registration (M05).
  ADD COLUMN economic_activity_code text,
  -- Size band codes are configuration (sources are silent on the bands; provisional values in config).
  ADD COLUMN size_band text,
  ADD COLUMN city text,
  ADD COLUMN contact_name text,
  ADD COLUMN contact_email text,
  -- Reason shown to the delegate for the latest rejection or suspension.
  ADD COLUMN status_reason text,
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN activated_at timestamptz,
  ADD COLUMN created_by uuid;

-- Lookups for the administrator queue and duplicate detection (same CR goes to admin resolution, J-EM-1).
CREATE INDEX establishments_status ON core.establishments (status, created_at);
CREATE INDEX establishments_cr ON core.establishments (cr_number) WHERE cr_number IS NOT NULL;

-- Second line of defence for the state machine: the application role cannot write an unlisted transition.
CREATE FUNCTION core.establishment_transition_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'draft'     AND NEW.status = 'pending')
    OR (OLD.status = 'rejected'  AND NEW.status = 'pending')
    OR (OLD.status = 'pending'   AND NEW.status IN ('active', 'rejected'))
    OR (OLD.status = 'active'    AND NEW.status = 'suspended')
    OR (OLD.status = 'suspended' AND NEW.status = 'active')
  ) THEN
    RAISE EXCEPTION 'establishment transition % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER establishment_transition_guard BEFORE UPDATE ON core.establishments
  FOR EACH ROW EXECUTE FUNCTION core.establishment_transition_guard();

-- Duplicate CR detection crosses tenants, so it runs as a definer function that returns a count only.
CREATE FUNCTION core.establishment_cr_duplicates(p_id uuid, p_cr text) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT count(*)::int FROM core.establishments WHERE cr_number = p_cr AND id <> p_id
$$;
REVOKE ALL ON FUNCTION core.establishment_cr_duplicates(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.establishment_cr_duplicates(uuid, text) TO app_rw;
