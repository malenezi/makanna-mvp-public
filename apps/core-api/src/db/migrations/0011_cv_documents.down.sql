-- Reverts 0011 (drops CV document records; stored objects must be removed separately).
DROP TRIGGER cv_transition_guard ON core.cv_documents;
DROP FUNCTION core.cv_transition_guard();
DROP TABLE core.cv_documents;
