import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

describe.skipIf(!hasDb)('admin audit verification endpoint (T-04-01, BR-08)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  it('verifies the chain and records the check as an admin action', async () => {
    const admin = randomUUID();
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/audit/verify')
      .set('Authorization', `Bearer ${await kit.sign(claims(admin, ['platform_admin']))}`)
      .set('X-Request-Id', 'req-verify-1')
      .expect(200);
    expect(res.body.ok).toBe(true);
    const [row] = await db.owner`SELECT actor_id, actor_role, action, request_id FROM audit.events
      WHERE action = 'audit.verified' AND actor_id = ${admin}`;
    expect(row).toMatchObject({ actor_role: 'platform_admin', request_id: 'req-verify-1' });
  });

  it('refuses a delegate', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/admin/audit/verify')
      .set(
        'Authorization',
        `Bearer ${await kit.sign(claims(randomUUID(), ['employer_delegate'], randomUUID()))}`,
      )
      .expect(403);
  });
});
