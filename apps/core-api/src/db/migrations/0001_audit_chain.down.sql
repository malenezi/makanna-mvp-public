-- Reverses 0001_audit_chain.sql structurally (owner only). Audit rows are kept; hash columns remain readable.
DROP TRIGGER IF EXISTS events_chain_append ON audit.events;
DROP FUNCTION IF EXISTS audit.anchor_head();
DROP FUNCTION IF EXISTS audit.verify_chain();
DROP FUNCTION IF EXISTS audit.chain_append();
