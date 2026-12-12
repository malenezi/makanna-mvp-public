import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withContext } from '../../src/db/tenant';
import { INVITATION_SENDER, MemoryInvitationSender } from '../../src/modules/identity-access';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { TENANT_FIXTURES } from './tenant-fixtures';

const A = randomUUID();
const ADMIN = randomUUID();

describe.skipIf(!hasDb)('Idempotency-Key on commands (T-04-02)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  const sender = new MemoryInvitationSender();
  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, A);
    app = await buildApp(kit.verifier, db.app, [], [{ token: INVITATION_SENDER, value: sender }]);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const auth = async (sub = ADMIN, roles = ['platform_admin'], est?: string) =>
    `Bearer ${await kit.sign(claims(sub, roles, est))}`;
  const create = async (key: string, body: Record<string, unknown>, a?: string) =>
    request(app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', a ?? (await auth()))
      .set('Idempotency-Key', key)
      .send(body);
  const body = (n: number) => ({
    role: 'employer_hr',
    establishmentId: A,
    channel: 'sms',
    contact: `05000040${String(n).padStart(2, '0')}`,
  });

  it('a replayed request returns the first response and runs the command once', async () => {
    const key = `key-${randomUUID()}`;
    const before = sender.sent.length;
    const first = await create(key, body(1));
    const second = await create(key, body(1));
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
    expect(sender.sent.length - before).toBe(1);
    const rows =
      await db.owner`SELECT count(*)::int AS n FROM audit.events WHERE action = 'invitation.created' AND entity_id = ${first.body.id}`;
    expect(rows[0]!.n).toBe(1);
    const out =
      await db.owner`SELECT count(*)::int AS n FROM outbox.messages WHERE topic = 'invitation.created' AND payload->>'invitationId' = ${first.body.id}`;
    expect(out[0]!.n).toBe(1);
  });

  it('the same key with a different body is refused', async () => {
    const key = `key-${randomUUID()}`;
    await create(key, body(2)).then((r) => expect(r.status).toBe(201));
    const res = await create(key, body(3));
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('keys are per user', async () => {
    const key = `key-${randomUUID()}`;
    const a = await create(key, body(4));
    const b = await create(key, body(4), await auth(randomUUID()));
    expect(b.status).toBe(201);
    expect(b.body.id).not.toBe(a.body.id);
  });

  it('a failed command releases its key', async () => {
    const key = `key-${randomUUID()}`;
    const fail = await create(key, { ...body(5), contact: 'real@gmail.com' });
    expect(fail.status).toBe(400);
    const ok = await create(key, body(5));
    expect(ok.status).toBe(201);
  });

  it('a replayed acceptance returns the grant instead of "already used"', async () => {
    await create(`key-${randomUUID()}`, body(6));
    const token = sender.sent.at(-1)!.link.split('/').at(-1)!;
    const user = randomUUID();
    const key = `accept-${randomUUID()}`;
    const send = async () =>
      request(app.getHttpServer())
        .post('/api/v1/invitations/accept')
        .set('Authorization', await auth(user, []))
        .set('Idempotency-Key', key)
        .send({ token });
    const first = await send();
    const second = await send();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  it('a malformed key is refused', async () => {
    const res = await create('short', body(7));
    expect(res.status).toBe(400);
  });

  it("one user cannot see another user's idempotency records", async () => {
    const n = await withContext(
      db.app,
      { userId: randomUUID(), role: 'platform_admin', establishmentId: null },
      async (tx) => {
        const [r] = await tx`SELECT count(*)::int AS n FROM core.idempotency_keys`;
        return r!.n as number;
      },
    );
    expect(n).toBe(0);
  });
});
