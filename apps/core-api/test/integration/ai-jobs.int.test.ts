import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signRequest } from '../../src/common/security/service-signature';
import { withContext } from '../../src/db/tenant';
import { AiJobsService } from '../../src/modules/matching';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SECRET = VECTOR_KEY;
const SYSTEM = { userId: null, role: 'system', establishmentId: null } as const;

describe.skipIf(!hasDb)('AI job callback (T-05-01, ADR-007)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let jobs: AiJobsService;
  let jobId: string;

  beforeAll(async () => {
    process.env.AI_SERVICE_SECRET = SECRET;
    db = await openTestDb();
    kit = await tokenKit();
    app = await buildApp(kit.verifier, db.app);
    jobs = app.get(AiJobsService);
    jobId = await withContext(db.app, SYSTEM, (tx) =>
      jobs.create(tx, {
        type: 'process_cv',
        subjectType: 'cv_document',
        subjectId: '00000000-0000-4000-8000-0000000000c1',
      }),
    );
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    delete process.env.AI_SERVICE_SECRET;
  });

  const path = (id: string) => `/api/v1/internal/ai-jobs/${id}/result`;
  const body = (id: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      jobId: id,
      type: 'process_cv',
      status: 'succeeded',
      result: { skills: [{ code: 'SK-SYN-001', confidence: 0.81 }] },
      versions: { extractor: 'lexical-v0', embedding: 'trigram-v0' },
      ...extra,
    });
  const send = (id: string, raw: string, signature?: string) => {
    const r = request(app.getHttpServer()).post(path(id)).set('Content-Type', 'application/json');
    if (signature !== undefined) r.set('X-Makanna-Signature', signature);
    return r.send(raw);
  };
  const signed = (id: string, raw: string) =>
    send(id, raw, signRequest(SECRET, 'POST', path(id), raw));

  it('creating a job records it as queued and announces it on the outbox', async () => {
    const [j] = await db.owner<
      { status: string }[]
    >`SELECT status FROM core.ai_jobs WHERE id = ${jobId}`;
    expect(j!.status).toBe('queued');
    const out = await db.owner`SELECT 1 FROM outbox.messages
      WHERE topic = 'ai_job.requested' AND payload->>'jobId' = ${jobId}`;
    expect(out.length).toBe(1);
  });

  it('refuses a callback without a valid service signature, even with a user token (401)', async () => {
    const raw = body(jobId);
    expect((await send(jobId, raw)).status).toBe(401);
    const stale = signRequest(
      SECRET,
      'POST',
      path(jobId),
      raw,
      Math.floor(Date.now() / 1000) - 600,
    );
    expect((await send(jobId, raw, stale)).status).toBe(401);
    const otherBody = signRequest(SECRET, 'POST', path(jobId), body(jobId, { status: 'failed' }));
    expect((await send(jobId, raw, otherBody)).status).toBe(401);
    const admin = `Bearer ${await kit.sign(claims('00000000-0000-4000-8000-0000000000a1', ['platform_admin']))}`;
    const res = await request(app.getHttpServer())
      .post(path(jobId))
      .set('Authorization', admin)
      .set('Content-Type', 'application/json')
      .send(raw);
    expect(res.status).toBe(401);
  });

  it('refuses a result for a job that was never dispatched (409)', async () => {
    expect((await signed(jobId, body(jobId))).status).toBe(409);
  });

  it('accepts one result for a dispatched job, audited with model versions and announced', async () => {
    await jobs.markDispatched(jobId);
    const raw = body(jobId);
    const res = await signed(jobId, raw);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ jobId, status: 'succeeded', repeated: false });
    const [j] = await db.owner<{ status: string; versions: Record<string, string> }[]>`
      SELECT status, versions FROM core.ai_jobs WHERE id = ${jobId}`;
    expect(j).toEqual({
      status: 'succeeded',
      versions: { extractor: 'lexical-v0', embedding: 'trigram-v0' },
    });
    const [a] = await db.owner<{ actor_role: string; model_version: string }[]>`
      SELECT actor_role, model_version FROM audit.events
      WHERE action = 'ai_job.succeeded' AND entity_id = ${jobId}`;
    expect(a).toEqual({
      actor_role: 'system',
      model_version: 'embedding=trigram-v0;extractor=lexical-v0',
    });
    const out = await db.owner`SELECT 1 FROM outbox.messages
      WHERE topic = 'ai_job.completed' AND payload->>'jobId' = ${jobId}`;
    expect(out.length).toBe(1);
  });

  it('a job stopped at the cost limit fails closed with an operator alert, no content (gap 6)', async () => {
    const stopped = await withContext(db.app, SYSTEM, (tx) =>
      jobs.create(tx, {
        type: 'process_cv',
        subjectType: 'cv_document',
        subjectId: '00000000-0000-4000-8000-0000000000c2',
      }),
    );
    await jobs.markDispatched(stopped);
    const raw = JSON.stringify({
      jobId: stopped,
      type: 'process_cv',
      status: 'failed',
      errorCode: 'COST_CAP_REACHED',
      versions: { service: 'makanna-ai-0.0.0', modelRefusals: '1' },
    });
    expect((await signed(stopped, raw)).status).toBe(200);
    const [a] = await db.owner<{ actor_role: string; payload: Record<string, unknown> }[]>`
      SELECT actor_role, payload FROM audit.events
      WHERE action = 'ai_cost.limit_reached' AND entity_id = ${stopped}`;
    expect(a).toEqual({
      actor_role: 'system',
      payload: { type: 'process_cv', errorCode: 'COST_CAP_REACHED' },
    });
    const [alert] = await db.owner<{ payload: Record<string, unknown> }[]>`
      SELECT payload FROM outbox.messages
      WHERE topic = 'ai.cost_limit_reached' AND payload->>'jobId' = ${stopped}`;
    expect(alert?.payload).toEqual({
      jobId: stopped,
      type: 'process_cv',
      errorCode: 'COST_CAP_REACHED',
    });
    // An ordinary failure raises no cost alert.
    const other = await withContext(db.app, SYSTEM, (tx) =>
      jobs.create(tx, {
        type: 'process_cv',
        subjectType: 'cv_document',
        subjectId: '00000000-0000-4000-8000-0000000000c3',
      }),
    );
    await jobs.markDispatched(other);
    const otherRaw = JSON.stringify({
      jobId: other,
      type: 'process_cv',
      status: 'failed',
      errorCode: 'MASKING_FAILED',
      versions: { service: 'makanna-ai-0.0.0' },
    });
    expect((await signed(other, otherRaw)).status).toBe(200);
    const none = await db.owner`SELECT 1 FROM outbox.messages
      WHERE topic = 'ai.cost_limit_reached' AND payload->>'jobId' = ${other}`;
    expect(none.length).toBe(0);
  });

  it('acknowledges the same body again and refuses a different one', async () => {
    const again = await signed(jobId, body(jobId));
    expect(again.status).toBe(200);
    expect(again.body.repeated).toBe(true);
    const changed = await signed(jobId, body(jobId, { versions: { extractor: 'other' } }));
    expect(changed.status).toBe(409);
  });

  it('validates the body and answers 404 for an unknown job', async () => {
    const unknown = '00000000-0000-4000-8000-0000000000ff';
    expect((await signed(unknown, body(unknown))).status).toBe(404);
    expect((await signed(jobId, body(jobId, { type: 'rank_people' }))).status).toBe(400);
  });

  it('application sessions other than system cannot read or write jobs', async () => {
    const seen = await withContext(
      db.app,
      { userId: '00000000-0000-4000-8000-0000000000b1', role: 'seeker', establishmentId: null },
      (tx) => tx`SELECT 1 FROM core.ai_jobs`,
    );
    expect(seen.length).toBe(0);
    await expect(
      withContext(
        db.app,
        { userId: null, role: 'platform_admin', establishmentId: null },
        (tx) =>
          tx`INSERT INTO core.ai_jobs (type, subject_type, subject_id)
          VALUES ('embed_vacancy', 'vacancy', gen_random_uuid())`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
