import { randomUUID } from 'node:crypto';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

const SEEKER = randomUUID();
const OTHER = randomUUID();
const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const STORE = mkdtempSync(join(tmpdir(), 'mk-storage-'));
const fakePdf = Buffer.from('%PDF-1.7\n% synthetic CV for tests\n%%EOF\n');

describe.skipIf(!hasDb)('CV upload to quarantine (T-04-08, C2.2, C2.7, BR-05, ADR-015)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  const versions: Record<string, number> = {};

  beforeAll(async () => {
    process.env.DEV_STORAGE_DIR = STORE;
    db = await openTestDb();
    kit = await tokenKit();
    for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
      versions[r.purpose_code] = r.version;
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    delete process.env.DEV_STORAGE_DIR;
  });

  const http = () => request(app.getHttpServer());
  const seeker = async () => `Bearer ${await kit.sign(claims(SEEKER, ['seeker']))}`;
  const other = async () => `Bearer ${await kit.sign(claims(OTHER, ['seeker']))}`;
  const consent = async (granted: boolean) =>
    http()
      .post('/api/v1/me/consents')
      .set('Authorization', await seeker())
      .send({
        decisions: [{ purpose: 'cv_processing', version: versions.cv_processing, granted }],
      });
  const ask = async (body: Record<string, unknown>) =>
    http()
      .post('/api/v1/me/cv/uploads')
      .set('Authorization', await seeker())
      .send(body);
  const put = (url: string, type: string, body: Buffer) =>
    http().put(new URL(url).pathname).set('Content-Type', type).send(body);
  const objectFile = (id: string) => join(STORE, 'quarantine', 'cv', id);

  it('refuses any upload before the cv_processing consent (BR-05)', async () => {
    const res = await ask({ fileName: 'cv.pdf', contentType: PDF, size: fakePdf.length });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CONSENT_REQUIRED');
  });

  it('refuses other types and files over 5 MB before any upload', async () => {
    await consent(true);
    expect((await ask({ fileName: 'cv.png', contentType: 'image/png', size: 10 })).status).toBe(
      400,
    );
    expect(
      (await ask({ fileName: 'cv.pdf', contentType: PDF, size: 6 * 1024 * 1024 })).status,
    ).toBe(400);
  });

  let firstId: string;
  it('uploads through the presigned URL into quarantine, then waits for the scan', async () => {
    const res = await ask({ fileName: 'سيرتي.pdf', contentType: PDF, size: fakePdf.length });
    expect(res.status).toBe(201);
    expect(res.body.document.status).toBe('awaiting_upload');
    expect(res.body.upload).toMatchObject({ method: 'PUT', headers: { 'Content-Type': PDF } });
    firstId = res.body.document.id;
    // Nothing arrived yet.
    expect(
      (
        await http()
          .post(`/api/v1/me/cv/${firstId}/complete`)
          .set('Authorization', await seeker())
      ).status,
    ).toBe(409);
    expect((await put(res.body.upload.url, PDF, fakePdf)).status).toBe(204);
    expect(existsSync(objectFile(firstId))).toBe(true);
    const done = await http()
      .post(`/api/v1/me/cv/${firstId}/complete`)
      .set('Authorization', await seeker());
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({
      status: 'scan_pending',
      format: 'pdf',
      bytes: fakePdf.length,
    });
    const outbox =
      await db.owner`SELECT 1 FROM outbox.messages WHERE topic = 'cv.uploaded' AND payload->>'documentId' = ${firstId}`;
    expect(outbox).toHaveLength(1);
    // The file name is never stored.
    const cols = await db.owner<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_schema = 'core' AND table_name = 'cv_documents'`;
    expect(cols.map((c) => c.column_name)).not.toContain('file_name');
    const list = await http()
      .get('/api/v1/me/cv')
      .set('Authorization', await seeker());
    expect(list.body.current.id).toBe(firstId);
  });

  it('the signed URL enforces type, size and signature', async () => {
    const res = await ask({ fileName: 'cv.pdf', contentType: PDF, size: 20 });
    const url = res.body.upload.url as string;
    expect((await put(url, DOCX, fakePdf)).status).toBe(400);
    expect((await put(url, PDF, Buffer.alloc(21, 0x25))).status).toBe(413);
    expect((await put(`${url.slice(0, -3)}abc`, PDF, Buffer.from('%PDF-'))).status).toBe(404);
  });

  it('rejects a file whose bytes are not what it claims, and deletes it', async () => {
    const res = await ask({ fileName: 'cv.docx', contentType: DOCX, size: 64 });
    const id = res.body.document.id;
    await put(res.body.upload.url, DOCX, Buffer.from('MZ this is not a docx'));
    const done = await http()
      .post(`/api/v1/me/cv/${id}/complete`)
      .set('Authorization', await seeker());
    expect(done.body).toMatchObject({ status: 'rejected', statusReason: 'type_mismatch' });
    expect(existsSync(objectFile(id))).toBe(false);
    expect(
      (
        await http()
          .get('/api/v1/me/cv')
          .set('Authorization', await seeker())
      ).body.current.id,
    ).toBe(firstId);
  });

  let secondId: string;
  it('a new verified CV replaces the previous one and removes its file', async () => {
    const res = await ask({ fileName: 'cv2.pdf', contentType: PDF, size: fakePdf.length });
    secondId = res.body.document.id;
    await put(res.body.upload.url, PDF, fakePdf);
    await http()
      .post(`/api/v1/me/cv/${secondId}/complete`)
      .set('Authorization', await seeker());
    const list = (
      await http()
        .get('/api/v1/me/cv')
        .set('Authorization', await seeker())
    ).body;
    expect(list.current.id).toBe(secondId);
    expect(list.items.find((d: { id: string }) => d.id === firstId).status).toBe('replaced');
    expect(existsSync(objectFile(firstId))).toBe(false);
  });

  it("another person can neither see nor delete the seeker's CV (404)", async () => {
    const o = await other();
    expect((await http().get('/api/v1/me/cv').set('Authorization', o)).body.current).toBeNull();
    expect((await http().delete(`/api/v1/me/cv/${secondId}`).set('Authorization', o)).status).toBe(
      404,
    );
    expect(
      (await http().post(`/api/v1/me/cv/${secondId}/complete`).set('Authorization', o)).status,
    ).toBe(403);
  });

  it('deleting removes the file at once and keeps an audited record', async () => {
    const res = await http()
      .delete(`/api/v1/me/cv/${secondId}`)
      .set('Authorization', await seeker());
    expect(res.body).toEqual({ deleted: true });
    expect(existsSync(objectFile(secondId))).toBe(false);
    const actions = await db.owner<{ action: string }[]>`
      SELECT action FROM audit.events WHERE actor_id = ${SEEKER} AND action LIKE 'cv.%' ORDER BY chain_seq`;
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'cv.upload_requested',
        'cv.uploaded',
        'cv.rejected',
        'cv.replaced',
        'cv.deleted',
      ]),
    );
  });

  it('after withdrawing cv_processing, uploads stop again', async () => {
    await consent(false);
    expect((await ask({ fileName: 'cv.pdf', contentType: PDF, size: 10 })).status).toBe(403);
  });

  it('the database refuses to start parsing a CV once cv_processing is withdrawn (BR-05, C7.2)', async () => {
    // A document that passed the scan while consent stood. The job that would parse it runs as `system` on
    // behalf of the owner (the person policy only lets a write keep the owner's user id).
    const [doc] = await db.owner<{ id: string }[]>`INSERT INTO core.cv_documents
        (user_id, object_key, content_type, declared_bytes, status, upload_expires_at)
      VALUES (${SEEKER}, ${`quarantine/cv/${randomUUID()}`}, ${PDF}, 10, 'clean', now())
      RETURNING id`;
    const parseAsJob = () =>
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'system', true), set_config('app.user_id', ${SEEKER}, true)`;
        await tx`UPDATE core.cv_documents SET status = 'parsing' WHERE id = ${doc!.id}`;
      });
    // Consent is not standing (the previous test withdrew it): refused by the database, not only the API.
    await expect(parseAsJob()).rejects.toThrow(/cv_processing consent/);
    // With no context at all the consent cannot be seen, so the answer is still refusal.
    await expect(
      db.app.begin(
        async (tx) => tx`UPDATE core.cv_documents SET status = 'parsing' WHERE id = ${doc!.id}`,
      ),
    ).resolves.toBeDefined(); // RLS hides the row from a context-less session: nothing is updated
    const [still] = await db.owner<{ status: string }[]>`
      SELECT status FROM core.cv_documents WHERE id = ${doc!.id}`;
    expect(still!.status).toBe('clean');
    // Granting again lets the job proceed.
    expect((await consent(true)).status).toBe(200);
    await parseAsJob();
    const [now] = await db.owner<{ status: string }[]>`
      SELECT status FROM core.cv_documents WHERE id = ${doc!.id}`;
    expect(now!.status).toBe('parsing');
  });

  it('the database refuses skipping the scan', async () => {
    await expect(
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${SEEKER}, true)`;
        await tx`UPDATE core.cv_documents SET status = 'parsing' WHERE id = ${firstId}`;
      }),
    ).rejects.toThrow(/not allowed/);
  });
});
