import type { Queryable } from '../../../db/database';
import { type AuditEventInput, type AuditRecord, validateAuditEvent } from '../domain/audit-event';

export class InvalidAuditEventError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid audit event: ${problems.join('; ')}`);
  }
}

/**
 * Writes audit events inside the caller's business transaction, so the state change and its audit record
 * commit or roll back together. The database chains the record (ADR-008).
 */
export class AuditWriter {
  async write(db: Queryable, e: AuditEventInput): Promise<AuditRecord> {
    const problems = validateAuditEvent(e);
    if (problems.length) throw new InvalidAuditEventError(problems);
    const payload = (e.payload ?? {}) as Parameters<Queryable['json']>[0];
    const [row] = await db<
      { chain_seq: string; hash: string; prev_hash: string; occurred_at: Date }[]
    >`INSERT INTO audit.events
        (actor_id, actor_role, action, entity_type, entity_id, establishment_id, model_version, request_id, payload)
      VALUES (${e.actor.id}, ${e.actor.role}, ${e.action}, ${e.entity.type}, ${e.entity.id},
        ${e.establishmentId ?? null}, ${e.modelVersion ?? null}, ${e.requestId ?? null}, ${db.json(payload)})
      RETURNING chain_seq, hash, prev_hash, occurred_at`;
    return {
      chainSeq: Number(row!.chain_seq),
      hash: row!.hash,
      prevHash: row!.prev_hash,
      occurredAt: row!.occurred_at,
    };
  }
}
