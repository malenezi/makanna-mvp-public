-- Reverts 0007. Rows in status 'draft' must be removed or moved first, or the old constraint fails.
DROP FUNCTION core.establishment_cr_duplicates(uuid, text);
DROP TRIGGER establishment_transition_guard ON core.establishments;
DROP FUNCTION core.establishment_transition_guard();
DROP INDEX core.establishments_cr;
DROP INDEX core.establishments_status;
ALTER TABLE core.establishments
  DROP COLUMN created_by, DROP COLUMN activated_at, DROP COLUMN submitted_at, DROP COLUMN status_reason,
  DROP COLUMN contact_email, DROP COLUMN contact_name, DROP COLUMN city, DROP COLUMN size_band,
  DROP COLUMN economic_activity_code, DROP COLUMN cr_number;
ALTER TABLE core.establishments DROP CONSTRAINT establishments_status_check;
ALTER TABLE core.establishments ADD CONSTRAINT establishments_status_check
  CHECK (status IN ('pending', 'active', 'suspended', 'rejected'));
