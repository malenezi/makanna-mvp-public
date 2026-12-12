import type { Queryable } from '../../../db/database';
import type { AnchorSink } from '../infrastructure/anchor-sink';

export interface ChainVerification {
  ok: boolean;
  checked: number;
  firstBadSeq: number | null;
  reason: string | null;
  headHash: string;
}

/** Daily verification and anchoring (T-04-01). A failed verification is an incident, never auto-repaired. */
export class AuditVerifier {
  async verify(db: Queryable): Promise<ChainVerification> {
    const [r] = await db<
      {
        ok: boolean;
        checked: string;
        first_bad_seq: string | null;
        reason: string | null;
        head_hash: string;
      }[]
    >`SELECT * FROM audit.verify_chain()`;
    return {
      ok: r!.ok,
      checked: Number(r!.checked),
      firstBadSeq: r!.first_bad_seq === null ? null : Number(r!.first_bad_seq),
      reason: r!.reason,
      headHash: r!.head_hash,
    };
  }

  /** Copies the head into the database anchors table and to an external sink. Verifies first. */
  async anchor(db: Queryable, sink: AnchorSink): Promise<{ seq: number; hash: string }> {
    const v = await this.verify(db);
    if (!v.ok) throw new Error(`audit chain verification failed at ${v.firstBadSeq}: ${v.reason}`);
    const [a] = await db<
      { seq: string; hash: string; anchored_at: Date }[]
    >`SELECT * FROM audit.anchor_head()`;
    const anchor = { seq: Number(a!.seq), hash: a!.hash, anchoredAt: a!.anchored_at.toISOString() };
    await sink.put(anchor);
    return { seq: anchor.seq, hash: anchor.hash };
  }
}
