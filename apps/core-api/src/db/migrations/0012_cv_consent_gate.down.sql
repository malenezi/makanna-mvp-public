-- Reverts 0012.
DROP TRIGGER cv_transition_guard_z_consent ON core.cv_documents;
DROP FUNCTION core.cv_consent_gate();
DROP FUNCTION core.consent_allows(uuid, text);
