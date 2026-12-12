-- Reverts 0009 (drops consent records).
DROP VIEW core.consent_state;
DROP TABLE core.consent_records;
DROP TABLE core.consent_purpose_versions;
DROP TABLE core.consent_purposes;
