-- Reverses 0004_outbox_idempotency.sql (owner only).
DROP TABLE IF EXISTS core.idempotency_keys;
DROP TABLE IF EXISTS outbox.processed;
DROP INDEX IF EXISTS outbox.messages_unpublished_idx;
ALTER TABLE outbox.messages DROP COLUMN IF EXISTS available_at, DROP COLUMN IF EXISTS last_error,
  DROP COLUMN IF EXISTS attempts, DROP COLUMN IF EXISTS establishment_id;
