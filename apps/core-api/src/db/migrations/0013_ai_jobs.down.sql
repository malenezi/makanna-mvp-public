-- Reverts 0013.
DROP TRIGGER ai_job_transition_guard ON core.ai_jobs;
DROP FUNCTION core.ai_job_transition_guard();
DROP TABLE core.ai_jobs;
