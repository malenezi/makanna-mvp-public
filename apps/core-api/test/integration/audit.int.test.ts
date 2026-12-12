import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AuditVerifier,
  AuditWriter,
  InvalidAuditEventError,
  MemoryAnchorSink,
} from '../../src/modules/audit';
import { hasDb, openTestDb, type TestDb } from './db';

const ADMIN = '00000000-0000-4000-8000-0000000000a1';
const EST = '00000000-0000-4000-8000-0000000000e1';

const event = (n: number) => ({
  actor: { id: ADMIN, role: 'platform_admin' },
  action: 'establishment.activated',
  entity: { type: 'establishment', id: `est-${n}` },
  establishmentId: EST,
  modelVersion: 'none',
  payload: { from: 'pending', to: 'active', n },
});

/** Runs fn inside a transaction that is always rolled back, so tampering never leaks into other tests. */
async function inRolledBackTx(db: TestDb, fn: (tx: TestDb['owner']) => Promise<void>) {
  await db.owner
    .begin(async (tx) => {
      await fn(tx as unknown as TestDb['owner']);
      throw new Error('rollback');
    })
    .catch((e: Error) => {
      if (e.message !== 'rollback') throw e;
    });
}

describe.skipIf(!hasDb)('audit log M12 (T-04-01, BR-08, ADR-008)', () => {
  let db: TestDb;
  const writer = new AuditWriter();
  const verifier = new AuditVerifier();

  beforeAll(async () => {
    db = await openTestDb();
  });
  afterAll(async () => db?.close());

  it('chains records written by the application role', async () => {
    const before = await verifier.verify(db.app);
    const a = await writer.write(db.app, event(1));
    const b = await writer.write(db.app, event(2));
    expect(b.chainSeq).toBe(a.chainSeq + 1);
    expect(b.prevHash).toBe(a.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    const after = await verifier.verify(db.app);
    expect(after).toMatchObject({ ok: true, checked: before.checked + 2, headHash: b.hash });
  });

  it('records actor, role, establishment and model version', async () => {
    const r = await writer.write(db.app, event(3));
    const [row] = await db.owner`SELECT * FROM audit.events WHERE chain_seq = ${r.chainSeq}`;
    expect(row).toMatchObject({
      actor_id: ADMIN,
      actor_role: 'platform_admin',
      establishment_id: EST,
      model_version: 'none',
    });
  });

  it('ignores caller-supplied time, sequence and hashes', async () => {
    const [row] = await db.app`INSERT INTO audit.events
      (actor_role, action, entity_type, entity_id, occurred_at, chain_seq, prev_hash, hash)
      VALUES ('system', 'test.forged', 't', '1', '2000-01-01', 1, 'x', 'y')
      RETURNING occurred_at, chain_seq, hash`;
    expect(new Date(row!.occurred_at).getFullYear()).toBeGreaterThan(2000);
    expect(row!.hash).not.toBe('y');
    expect((await verifier.verify(db.app)).ok).toBe(true);
  });

  it('rejects UPDATE, DELETE and TRUNCATE for the application role', async () => {
    await expect(db.app`UPDATE audit.events SET action = 'x.y'`).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.app`DELETE FROM audit.events`).rejects.toThrow(/permission denied/);
    await expect(db.app`TRUNCATE audit.events`).rejects.toThrow(/permission denied/);
    await expect(db.app`UPDATE audit.chain_head SET seq = 0`).rejects.toThrow(/permission denied/);
  });

  it('rejects UPDATE, DELETE and TRUNCATE for the owner too', async () => {
    await expect(db.owner`UPDATE audit.events SET action = 'x.y'`).rejects.toThrow(/append-only/);
    await expect(db.owner`DELETE FROM audit.events`).rejects.toThrow(/append-only/);
    await expect(db.owner`TRUNCATE audit.events`).rejects.toThrow(/append-only/);
    await expect(db.owner`DELETE FROM audit.anchors`).rejects.toThrow(/append-only/);
  });

  it('detects a changed record (tamper test)', async () => {
    const r = await writer.write(db.app, event(4));
    await inRolledBackTx(db, async (tx) => {
      await tx`ALTER TABLE audit.events DISABLE TRIGGER events_no_change`;
      await tx`UPDATE audit.events SET payload = '{"to":"rejected"}' WHERE chain_seq = ${r.chainSeq}`;
      const v = await verifier.verify(tx);
      expect(v).toMatchObject({ ok: false, firstBadSeq: r.chainSeq, reason: 'content changed' });
    });
    expect((await verifier.verify(db.app)).ok).toBe(true);
  });

  it('detects a deleted record in the middle and at the tail', async () => {
    const a = await writer.write(db.app, event(5));
    await writer.write(db.app, event(6));
    await inRolledBackTx(db, async (tx) => {
      await tx`ALTER TABLE audit.events DISABLE TRIGGER events_no_change`;
      await tx`DELETE FROM audit.events WHERE chain_seq = ${a.chainSeq}`;
      expect(await verifier.verify(tx)).toMatchObject({ ok: false, reason: 'missing record' });
    });
    await inRolledBackTx(db, async (tx) => {
      await tx`ALTER TABLE audit.events DISABLE TRIGGER events_no_change`;
      await tx`DELETE FROM audit.events WHERE chain_seq = (SELECT max(chain_seq) FROM audit.events)`;
      expect(await verifier.verify(tx)).toMatchObject({ ok: false, reason: 'head mismatch' });
    });
  });

  it('detects a rewritten tail through the anchors', async () => {
    const sink = new MemoryAnchorSink();
    const anchored = await verifier.anchor(db.app, sink);
    expect(sink.anchors.at(-1)).toMatchObject(anchored);
    await inRolledBackTx(db, async (tx) => {
      // A superuser deletes the anchored record and rewinds the head: the anchor still exposes it.
      await tx`ALTER TABLE audit.events DISABLE TRIGGER events_no_change`;
      await tx`DELETE FROM audit.events WHERE chain_seq = ${anchored.seq}`;
      await tx`UPDATE audit.chain_head SET seq = ${anchored.seq - 1},
        hash = (SELECT hash FROM audit.events WHERE chain_seq = ${anchored.seq - 1})`;
      expect(await verifier.verify(tx)).toMatchObject({ ok: false, reason: 'anchor mismatch' });
    });
  });

  it('keeps the chain intact when a business transaction rolls back', async () => {
    await db.app
      .begin(async (tx) => {
        await writer.write(tx, event(7));
        throw new Error('business failure');
      })
      .catch(() => undefined);
    const r = await writer.write(db.app, event(8));
    const v = await verifier.verify(db.app);
    expect(v).toMatchObject({ ok: true, headHash: r.hash });
  });

  it('keeps the chain intact under concurrent writers', async () => {
    await Promise.all(Array.from({ length: 24 }, (_, i) => writer.write(db.app, event(100 + i))));
    expect((await verifier.verify(db.app)).ok).toBe(true);
  });

  it('refuses events with personal data before touching the database', async () => {
    await expect(
      writer.write(db.app, { ...event(9), payload: { email: 'a@b.test' } }),
    ).rejects.toBeInstanceOf(InvalidAuditEventError);
  });
});
