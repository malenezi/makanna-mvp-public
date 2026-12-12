-- T-04-01 (ADR-008, BR-08, C7.4): hash-chained, append-only audit log.
-- Expand-only: adds columns and objects; no existing column is dropped or changed.
-- Rollback: 0001_audit_chain.down.sql (owner only; audit history is never deleted by it).

ALTER TABLE audit.events
  ADD COLUMN IF NOT EXISTS chain_seq bigint,
  ADD COLUMN IF NOT EXISTS prev_hash text,
  ADD COLUMN IF NOT EXISTS hash text,
  ADD COLUMN IF NOT EXISTS model_version text,
  ADD COLUMN IF NOT EXISTS request_id text;

-- Single-row head of the chain. Only SECURITY DEFINER functions below touch it.
CREATE TABLE IF NOT EXISTS audit.chain_head (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  seq bigint NOT NULL,
  hash text NOT NULL
);
INSERT INTO audit.chain_head (id, seq, hash) VALUES (true, 0, repeat('0', 64)) ON CONFLICT DO NOTHING;
REVOKE ALL ON audit.chain_head FROM PUBLIC;

-- Head hashes copied at intervals; also written outside the database by the anchoring job.
CREATE TABLE IF NOT EXISTS audit.anchors (
  id bigserial PRIMARY KEY,
  anchored_at timestamptz NOT NULL DEFAULT now(),
  seq bigint NOT NULL,
  hash text NOT NULL
);
REVOKE ALL ON audit.anchors FROM PUBLIC;

-- Canonical digest: SHA-256 over a JSON array of every field, so no field can be shifted into another.
CREATE OR REPLACE FUNCTION audit.event_digest(e audit.events) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT encode(digest(jsonb_build_array(
    e.prev_hash, e.chain_seq,
    to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    e.actor_id, e.actor_role, e.action, e.entity_type, e.entity_id,
    e.establishment_id, e.model_version, e.request_id, e.payload
  )::text, 'sha256'), 'hex')
$$;

-- Backfill rows written before this migration, in insertion order.
DO $$
DECLARE r audit.events; s bigint := 0; h text := repeat('0', 64);
BEGIN
  FOR r IN SELECT * FROM audit.events WHERE hash IS NULL ORDER BY id LOOP
    s := s + 1;
    r.chain_seq := s; r.prev_hash := h;
    h := audit.event_digest(r);
    UPDATE audit.events SET chain_seq = s, prev_hash = r.prev_hash, hash = h WHERE id = r.id;
  END LOOP;
  IF s > 0 THEN UPDATE audit.chain_head SET seq = s, hash = h; END IF;
END $$;

ALTER TABLE audit.events
  ALTER COLUMN chain_seq SET NOT NULL,
  ALTER COLUMN prev_hash SET NOT NULL,
  ALTER COLUMN hash SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS events_chain_seq_key ON audit.events (chain_seq);
CREATE INDEX IF NOT EXISTS events_entity_idx ON audit.events (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS events_establishment_idx ON audit.events (establishment_id, occurred_at);

-- Append: serialized by the row lock on the head, so chain order is commit order.
-- The writer cannot choose the time, sequence or hashes; they are always set here.
CREATE OR REPLACE FUNCTION audit.chain_append() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE h audit.chain_head;
BEGIN
  SELECT * INTO h FROM audit.chain_head WHERE id FOR UPDATE;
  NEW.occurred_at := now();
  NEW.chain_seq := h.seq + 1;
  NEW.prev_hash := h.hash;
  NEW.hash := audit.event_digest(NEW);
  UPDATE audit.chain_head SET seq = NEW.chain_seq, hash = NEW.hash WHERE id;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION audit.reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit records are append-only' USING ERRCODE = 'insufficient_privilege';
END $$;

DROP TRIGGER IF EXISTS events_chain_append ON audit.events;
CREATE TRIGGER events_chain_append BEFORE INSERT ON audit.events
  FOR EACH ROW EXECUTE FUNCTION audit.chain_append();
-- Statement-level, so even an UPDATE or DELETE that matches no row is refused.
DROP TRIGGER IF EXISTS events_no_change ON audit.events;
CREATE TRIGGER events_no_change BEFORE UPDATE OR DELETE OR TRUNCATE ON audit.events
  FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_change();
DROP TRIGGER IF EXISTS anchors_no_change ON audit.anchors;
CREATE TRIGGER anchors_no_change BEFORE UPDATE OR DELETE OR TRUNCATE ON audit.anchors
  FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_change();

-- Verifier: recomputes every hash in order, checks the head and every anchor.
CREATE OR REPLACE FUNCTION audit.verify_chain()
RETURNS TABLE (ok boolean, checked bigint, first_bad_seq bigint, reason text, head_hash text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE r audit.events; prev text := repeat('0', 64); n bigint := 0; a audit.anchors; hd audit.chain_head;
BEGIN
  FOR r IN SELECT * FROM audit.events ORDER BY chain_seq LOOP
    IF r.chain_seq <> n + 1 THEN
      RETURN QUERY SELECT false, n, n + 1, 'missing record', prev; RETURN;
    END IF;
    IF r.prev_hash <> prev THEN
      RETURN QUERY SELECT false, n, r.chain_seq, 'broken link', prev; RETURN;
    END IF;
    IF r.hash <> audit.event_digest(r) THEN
      RETURN QUERY SELECT false, n, r.chain_seq, 'content changed', prev; RETURN;
    END IF;
    prev := r.hash; n := n + 1;
  END LOOP;
  SELECT * INTO hd FROM audit.chain_head WHERE id;
  IF hd.seq <> n OR hd.hash <> prev THEN
    RETURN QUERY SELECT false, n, n + 1, 'head mismatch', prev; RETURN;
  END IF;
  FOR a IN SELECT * FROM audit.anchors ORDER BY id LOOP
    IF a.seq = 0 AND a.hash = repeat('0', 64) THEN CONTINUE; END IF;
    IF a.seq > n OR NOT EXISTS (SELECT 1 FROM audit.events e WHERE e.chain_seq = a.seq AND e.hash = a.hash) THEN
      RETURN QUERY SELECT false, n, a.seq, 'anchor mismatch', prev; RETURN;
    END IF;
  END LOOP;
  RETURN QUERY SELECT true, n, NULL::bigint, NULL::text, prev;
END $$;

CREATE OR REPLACE FUNCTION audit.anchor_head() RETURNS TABLE (seq bigint, hash text, anchored_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  RETURN QUERY INSERT INTO audit.anchors (seq, hash)
    SELECT h.seq, h.hash FROM audit.chain_head h WHERE h.id
    RETURNING audit.anchors.seq, audit.anchors.hash, audit.anchors.anchored_at;
END $$;

REVOKE ALL ON FUNCTION audit.chain_append(), audit.verify_chain(), audit.anchor_head() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit.verify_chain() TO app_audit_writer, app_reporting;
GRANT EXECUTE ON FUNCTION audit.anchor_head() TO app_audit_writer;
GRANT SELECT ON audit.anchors TO app_reporting;
-- INSERT ... RETURNING needs SELECT on the returned columns only.
GRANT SELECT (chain_seq, prev_hash, hash, occurred_at) ON audit.events TO app_audit_writer;
