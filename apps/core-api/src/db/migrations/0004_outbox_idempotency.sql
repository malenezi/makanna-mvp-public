-- T-04-02 (RFP §4.3, ADR-007): transactional outbox, consumer inbox, and Idempotency-Key records.

ALTER TABLE outbox.messages
  ADD COLUMN IF NOT EXISTS establishment_id uuid,
  ADD COLUMN IF NOT EXISTS attempts int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS available_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS messages_unpublished_idx ON outbox.messages (available_at) WHERE published_at IS NULL;
-- The relay runs as a system job; payloads hold identifiers only, never personal data.
GRANT SELECT, INSERT, UPDATE ON outbox.messages TO app_rw;

-- Consumers record each message they have applied, inside the same transaction as the effect,
-- so a message delivered twice has its effect once.
CREATE TABLE IF NOT EXISTS outbox.processed (
  consumer text NOT NULL,
  message_id uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, message_id)
);
GRANT SELECT, INSERT ON outbox.processed TO app_rw;

-- Idempotency-Key: one record per user and key. Responses can hold tenant data, so rows are
-- visible only to the user who made the request.
CREATE TABLE IF NOT EXISTS core.idempotency_keys (
  user_id uuid NOT NULL,
  key text NOT NULL CHECK (length(key) BETWEEN 8 AND 128),
  method text NOT NULL,
  path text NOT NULL,
  request_hash text NOT NULL,
  state text NOT NULL DEFAULT 'in_progress' CHECK (state IN ('in_progress', 'completed')),
  response_status int,
  response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (user_id, key)
);
ALTER TABLE core.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.idempotency_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_requests ON core.idempotency_keys;
CREATE POLICY own_requests ON core.idempotency_keys
  USING (user_id = core.ctx_user_id()) WITH CHECK (user_id = core.ctx_user_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON core.idempotency_keys TO app_rw;
