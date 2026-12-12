-- Reverts 0010 (drops seeker profiles).
DROP TABLE core.candidate_skills;
DROP TABLE core.candidate_qualifications;
DROP TABLE core.candidate_experiences;
DROP TABLE core.candidate_profiles;
DROP TABLE core.person_identity;
DROP PROCEDURE core.apply_person_policy(regclass);
