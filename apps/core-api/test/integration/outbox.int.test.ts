import { randomUUID } from 'node:crypto';
import { Queue } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BullMqPublisher, MemoryPublisher } from '../../src/common/outbox/bullmq-publisher';
import { OutboxRelay, addToOutbox, processOnce } from '../../src/common/outbox/outbox';
import { hasDb, openTestDb, type TestDb } from './db';

const VALKEY = process.env.VALKEY_URL ?? '';

describe.skipIf(!hasDb)('transactional outbox (T-04-02, ADR-007)', () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await openTestDb();
  });
  afterAll(async () => db?.close());

  const mark = () => ({ topic: 'test.happened', payload: { ref: randomUUID() } });

  it('writes nothing when the business transaction rolls back', async () => {
    const e = mark();
    await db.app
      .begin(async (tx) => {
        await addToOutbox(tx, e);
        throw new Error('business failure');
      })
      .catch(() => undefined);
    const rows =
      await db.owner`SELECT 1 FROM outbox.messages WHERE payload->>'ref' = ${e.payload.ref}`;
    expect(rows.length).toBe(0);
  });

  it('publishes each committed message once, in order', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await db.app.begin((tx) => addToOutbox(tx, mark())));
    const pub = new MemoryPublisher();
    const relay = new OutboxRelay(db.app, pub, 500);
    await relay.runOnce();
    await relay.runOnce();
    const mine = pub.published.filter((m) => ids.includes(m.id)).map((m) => m.id);
    expect(mine).toEqual(ids);
  });

  it('backs off and retries when the publisher fails', async () => {
    const id = await db.app.begin((tx) => addToOutbox(tx, mark()));
    const pub = new MemoryPublisher();
    pub.failNext = 1000;
    await new OutboxRelay(db.app, pub, 500).runOnce();
    const [r] =
      await db.owner`SELECT attempts, last_error, published_at, available_at > now() AS delayed FROM outbox.messages WHERE id = ${id}`;
    expect(r).toMatchObject({
      attempts: 1,
      last_error: 'publisher unavailable',
      published_at: null,
      delayed: true,
    });
    await db.owner`UPDATE outbox.messages SET available_at = now() WHERE id = ${id}`;
    pub.failNext = 0;
    await new OutboxRelay(db.app, pub, 500).runOnce();
    expect(pub.published.map((m) => m.id)).toContain(id);
  });

  it('two relays running together never publish the same message twice', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push(await db.app.begin((tx) => addToOutbox(tx, mark())));
    const a = new MemoryPublisher();
    const b = new MemoryPublisher();
    await Promise.all([
      new OutboxRelay(db.app, a, 5).runOnce(),
      new OutboxRelay(db.app, b, 5).runOnce(),
      new OutboxRelay(db.app, a, 5).runOnce(),
      new OutboxRelay(db.app, b, 5).runOnce(),
    ]);
    await new OutboxRelay(db.app, a, 500).runOnce();
    const all = [...a.published, ...b.published].map((m) => m.id).filter((id) => ids.includes(id));
    expect(all.sort()).toEqual([...ids].sort());
  });

  it('a consumer applies a redelivered message once (exactly-once effect)', async () => {
    const messageId = randomUUID();
    let effects = 0;
    for (let i = 0; i < 3; i++) {
      await db.app.begin((tx) =>
        processOnce(tx, 'test-consumer', messageId, async () => {
          effects += 1;
        }),
      );
    }
    expect(effects).toBe(1);
  });

  it('rejects a malformed topic', async () => {
    await expect(
      db.app.begin((tx) => addToOutbox(tx, { topic: 'Bad Topic', payload: {} })),
    ).rejects.toThrow(/invalid topic/);
  });

  it.skipIf(!VALKEY)('publishes to BullMQ on Valkey, deduplicating by message id', async () => {
    const pub = new BullMqPublisher({ url: VALKEY });
    const topic = `test.bullmq_${Date.now()}`;
    const m = { id: randomUUID(), topic, payload: { ref: 'x' }, attempts: 0 };
    try {
      await pub.publish(m);
      await pub.publish(m);
      const u = new URL(VALKEY);
      const q = new Queue(topic.replace(/\./g, '-'), {
        connection: { host: u.hostname, port: Number(u.port || 6379) },
      });
      expect(await q.getJobCounts('waiting')).toMatchObject({ waiting: 1 });
      expect((await q.getJob(m.id))?.data).toMatchObject({ messageId: m.id });
      await q.obliterate({ force: true });
      await q.close();
    } finally {
      await pub.close();
    }
  });
});
