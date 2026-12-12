# audit (M12)

Requirements: BR-08, C7.4, ADR-008. Task: T-04-01.

- `AuditWriter.write(tx, event)` records an event inside the caller's transaction. Actor, role, action, entity, establishment, model version and request id are recorded; time, sequence and hashes are set by the database.
- The payload never holds personal data or CV text; the writer refuses it.
- `audit.events` is append-only: the application roles have no UPDATE or DELETE grant, and a trigger rejects UPDATE, DELETE and TRUNCATE for every role, the owner included.
- Each record carries `prev_hash` and `hash` (SHA-256 over a canonical JSON array of its fields). Appends are serialized on `audit.chain_head`.
- `audit.verify_chain()` recomputes the chain and checks the head and every anchor. `pnpm audit:verify` runs it and anchors the head (database table plus an external sink). Scheduling: daily, from the staging runbook (T-11-07). Production sink: object-locked storage, provider chosen at contracting (D-02).
- A database superuser can still disable triggers; anchoring makes that detectable, not impossible (ADR-008 open risk).
