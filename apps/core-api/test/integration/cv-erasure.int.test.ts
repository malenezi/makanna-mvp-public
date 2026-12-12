import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signRequest } from '../../src/common/security/service-signature';
import { withContext } from '../../src/db/tenant';
import { CvErasureService } from '../../src/modules/candidates';
import { derivedArtifactKeys } from '../../src/modules/candidates/domain/cv';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../../src/modules/integration-ports';
import { AiJobsService } from '../../src/modules/matching';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

/**
 * CV erasure after withdrawal of the cv_processing consent: proposed product policy (11 Dec 2026), pending
 * legal validation at Gate 1. Covers immediate restriction, deletion of the file and derived artifacts,
 * queued AI jobs, cached responses, retries, the upload window, a legal hold, idempotency and audit.
 */
const SEEKER = randomUUID();
const PDF = 'application/pdf';
const STORE = mkdtempSync(join(tmpdir(), 'mk-erasure-'));
const MARKER = 'synthetic-cv-content-marker-7731';
const fakePdf = Buffer.from(`%PDF-1.7\n% ${MARKER}\n%%EOF\n`);
// Published synthetic test-vector key (not a credential).
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';

describe.skipIf(!hasDb)('CV erasure on cv_processing withdrawal (proposed policy)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let erasure: CvErasureService;
  let storage: ObjectStoragePort;
  const versions: Record<string, number> = {};
  let uploadedId: string;
  let openUploadId: string;
  let jobId: string;

  beforeAll(async () => {
    process.env.DEV_STORAGE_DIR = STORE;
    process.env.AI_SERVICE_SECRET = VECTOR_KEY;
    db = await openTestDb();
    kit = await tokenKit();
    for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
      versions[r.purpose_code] = r.version;
    app = await buildApp(kit.verifier, db.app);
    erasure = app.get(CvErasureService);
    storage = app.get(OBJECT_STORAGE_PORT);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    delete process.env.DEV_STORAGE_DIR;
    delete process.env.AI_SERVICE_SECRET;
  });

  const http = () => request(app.getHttpServer());
  const auth = async () => `Bearer ${await kit.sign(claims(SEEKER, ['seeker']))}`;
  const decide = async (purpose: string, granted: boolean) =>
    http()
      .post('/api/v1/me/consents')
      .set('Authorization', await auth())
      .send({ decisions: [{ purpose, version: versions[purpose], granted }] });
  const objectFile = (key: string) => join(STORE, ...key.split('/'));
  const statusOf = async (id: string) =>
    (
      await db.owner<
        { status: string; erasure_attempts: number; erasure_last_error: string | null }[]
      >`SELECT status, erasure_attempts, erasure_last_error FROM core.cv_documents WHERE id = ${id}`
    )[0]!;
  const auditFor = (id: string) =>
    db.owner<{ action: string; payload: Record<string, unknown> }[]>`
      SELECT action, payload FROM audit.events WHERE entity_id = ${id} ORDER BY chain_seq`;
  const system = <T>(fn: Parameters<typeof withContext<T>>[2]) =>
    withContext(db.app, { userId: SEEKER, role: 'system', establishmentId: null }, fn);

  it('sets up a seeker with a CV, an open upload, derived data, a cached response and a queued job', async () => {
    expect((await decide('cv_processing', true)).status).toBe(200);
    expect((await decide('matching', true)).status).toBe(200);
    // A complete upload (scan_pending), through the API.
    const ask = await http()
      .post('/api/v1/me/cv/uploads')
      .set('Authorization', await auth())
      .set('Idempotency-Key', `erasure-${randomUUID()}`)
      .send({ fileName: 'cv.pdf', contentType: PDF, size: fakePdf.length });
    expect(ask.status).toBe(201);
    uploadedId = ask.body.document.id;
    await http().put(new URL(ask.body.upload.url).pathname).set('Content-Type', PDF).send(fakePdf);
    const done = await http()
      .post(`/api/v1/me/cv/${uploadedId}/complete`)
      .set('Authorization', await auth());
    expect(done.body.status).toBe('scan_pending');
    // An upload URL still open when consent is withdrawn.
    const open = await http()
      .post('/api/v1/me/cv/uploads')
      .set('Authorization', await auth())
      .send({ fileName: 'cv2.pdf', contentType: PDF, size: fakePdf.length });
    openUploadId = open.body.document.id;
    // Derived artifacts a processing stage would have written.
    for (const k of derivedArtifactKeys(uploadedId)) {
      mkdirSync(dirname(objectFile(k)), { recursive: true });
      writeFileSync(objectFile(k), MARKER);
    }
    // Skills: one extracted from the CV, one the seeker edited (with CV evidence), one self-added.
    await db.owner`INSERT INTO core.candidate_skills
        (user_id, skill_code, source, source_span, confidence, taxonomy_version) VALUES
      (${SEEKER}, 'SK-SYN-EXTRACTED', 'extracted', ${MARKER}, 0.8, 'dev-sample-v0'),
      (${SEEKER}, 'SK-SYN-EDITED', 'edited', ${MARKER}, 0.7, 'dev-sample-v0'),
      (${SEEKER}, 'SK-SYN-SELF', 'self_added', NULL, NULL, 'dev-sample-v0')`;
    // A queued AI job about the uploaded document.
    jobId = await withContext(
      db.app,
      { userId: null, role: 'system', establishmentId: null },
      (tx) =>
        app.get(AiJobsService).create(tx, {
          type: 'process_cv',
          subjectType: 'cv_document',
          subjectId: uploadedId,
          userId: SEEKER,
        }),
    );
    const cached = await db.owner`SELECT 1 FROM core.idempotency_keys
      WHERE user_id = ${SEEKER} AND path LIKE '/api/v1/me/cv%'`;
    expect(cached.length).toBeGreaterThan(0);
    expect(existsSync(objectFile(`quarantine/cv/${uploadedId}`))).toBe(true);
  });

  it('withdrawal restricts at once and erases the file, derived artifacts, derived skills, cache and jobs', async () => {
    const res = await http()
      .post('/api/v1/me/consents/cv_processing/withdraw')
      .set('Authorization', await auth());
    expect(res.status).toBe(200);

    // The file is deleted at once; the record stays restricted (erasure_pending) until the signed upload
    // URL issued before the withdrawal expires, because that URL could still deliver a copy.
    expect(await statusOf(uploadedId)).toMatchObject({
      status: 'erasure_pending',
      erasure_last_error: 'UPLOAD_WINDOW_OPEN',
    });
    expect(existsSync(objectFile(`quarantine/cv/${uploadedId}`))).toBe(false);
    for (const k of derivedArtifactKeys(uploadedId)) expect(existsSync(objectFile(k))).toBe(false);

    const skills = await db.owner<{ skill_code: string; source_span: string | null }[]>`
      SELECT skill_code, source_span FROM core.candidate_skills WHERE user_id = ${SEEKER} ORDER BY skill_code`;
    expect(skills).toEqual([
      { skill_code: 'SK-SYN-EDITED', source_span: null },
      { skill_code: 'SK-SYN-SELF', source_span: null },
    ]);
    const cached = await db.owner`SELECT 1 FROM core.idempotency_keys
      WHERE user_id = ${SEEKER} AND path LIKE '/api/v1/me/cv%'`;
    expect(cached.length).toBe(0);
    const [job] = await db.owner<{ status: string; error_code: string }[]>`
      SELECT status, error_code FROM core.ai_jobs WHERE id = ${jobId}`;
    expect(job).toEqual({ status: 'cancelled', error_code: 'CONSENT_WITHDRAWN' });
  });

  it('a late AI result for the cancelled job is refused', async () => {
    const path = `/api/v1/internal/ai-jobs/${jobId}/result`;
    const raw = JSON.stringify({
      jobId,
      type: 'process_cv',
      status: 'succeeded',
      result: { skills: [] },
      versions: { extractor: 'lexical-v0' },
    });
    const res = await http()
      .post(path)
      .set('Content-Type', 'application/json')
      .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'POST', path, raw))
      .send(raw);
    expect(res.status).toBe(409);
  });

  it('keeps data under other purposes: the matching consent, the profile and own skills stay', async () => {
    const mine = await http()
      .get('/api/v1/me/consents')
      .set('Authorization', await auth());
    const state = Object.fromEntries(
      (mine.body.purposes as { purpose: string; state: string }[]).map((p) => [p.purpose, p.state]),
    );
    expect(state).toMatchObject({ cv_processing: 'withdrawn', matching: 'granted' });
    const profile = await db.owner`SELECT 1 FROM core.candidate_profiles WHERE user_id = ${SEEKER}`;
    expect(profile.length).toBe(1);
  });

  it('upload URLs still open stay restricted and are erased (again) once they expire', async () => {
    const pending = await statusOf(openUploadId);
    expect(pending).toMatchObject({
      status: 'erasure_pending',
      erasure_last_error: 'UPLOAD_WINDOW_OPEN',
    });
    // The seeker can neither complete nor delete it while erasure runs.
    expect(
      (
        await http()
          .post(`/api/v1/me/cv/${openUploadId}/complete`)
          .set('Authorization', await auth())
      ).status,
    ).toBe(403);
    expect(
      (
        await http()
          .delete(`/api/v1/me/cv/${openUploadId}`)
          .set('Authorization', await auth())
      ).status,
    ).toBe(409);
    const later = new Date(Date.now() + 60 * 60 * 1000);
    // A copy delivered late through the old URL is caught by the second deletion.
    writeFileSync(objectFile(`quarantine/cv/${uploadedId}`), MARKER);
    expect(await erasure.eraseFor(SEEKER, later)).toEqual({ erased: 2, retained: 0, pending: 0 });
    expect((await statusOf(openUploadId)).status).toBe('erased');
    expect((await statusOf(uploadedId)).status).toBe('erased');
    expect(existsSync(objectFile(`quarantine/cv/${uploadedId}`))).toBe(false);
  });

  it('a storage failure leaves the document restricted, counts the attempt, and the sweep retries', async () => {
    const [doc] = await db.owner<{ id: string }[]>`INSERT INTO core.cv_documents
        (user_id, object_key, content_type, declared_bytes, status, upload_expires_at, erasure_requested_at)
      VALUES (${SEEKER}, ${`quarantine/cv/${randomUUID()}`}, ${PDF}, 10, 'erasure_pending', now() - interval '1 hour', now())
      RETURNING id`;
    const real = storage.delete.bind(storage);
    storage.delete = async () => {
      throw new Error('storage down');
    };
    try {
      expect(await erasure.eraseFor(SEEKER)).toEqual({ erased: 0, retained: 0, pending: 1 });
    } finally {
      storage.delete = real;
    }
    expect(await statusOf(doc!.id)).toEqual({
      status: 'erasure_pending',
      erasure_attempts: 1,
      erasure_last_error: 'STORAGE_UNAVAILABLE',
    });
    expect((await erasure.sweep()).erased).toBeGreaterThanOrEqual(1);
    expect((await statusOf(doc!.id)).status).toBe('erased');
    const actions = (await auditFor(doc!.id)).map((a) => a.action);
    expect(actions).toEqual(['cv.erasure_retry_scheduled', 'cv.erased']);
  });

  it('a documented legal retention obligation stops deletion and keeps access restricted', async () => {
    const key = `quarantine/cv/${randomUUID()}`;
    mkdirSync(dirname(objectFile(key)), { recursive: true });
    writeFileSync(objectFile(key), MARKER);
    const [doc] = await db.owner<{ id: string }[]>`INSERT INTO core.cv_documents
        (user_id, object_key, content_type, declared_bytes, status, upload_expires_at, retention_hold_reason)
      VALUES (${SEEKER}, ${key}, ${PDF}, 10, 'erasure_pending', now() - interval '1 hour', 'SYNTHETIC_TEST_HOLD')
      RETURNING id`;
    expect((await erasure.eraseFor(SEEKER)).retained).toBe(1);
    expect((await statusOf(doc!.id)).status).toBe('retained');
    expect(existsSync(objectFile(key))).toBe(true);
    expect(
      (
        await http()
          .delete(`/api/v1/me/cv/${doc!.id}`)
          .set('Authorization', await auth())
      ).status,
    ).toBe(409);
    expect((await auditFor(doc!.id)).map((a) => a.action)).toEqual(['cv.erasure_withheld']);
  });

  it('is idempotent: repeating the erasure or the withdrawal changes nothing', async () => {
    const before = await db.owner`SELECT id, status, erased_at FROM core.cv_documents
      WHERE user_id = ${SEEKER} ORDER BY id`;
    expect(await erasure.eraseFor(SEEKER)).toEqual({ erased: 0, retained: 0, pending: 0 });
    expect(
      (
        await http()
          .post('/api/v1/me/consents/cv_processing/withdraw')
          .set('Authorization', await auth())
      ).status,
    ).toBe(409);
    // Granting and withdrawing again runs the workflow again without disturbing finished records.
    expect((await decide('cv_processing', true)).status).toBe(200);
    expect(
      (
        await http()
          .post('/api/v1/me/consents/cv_processing/withdraw')
          .set('Authorization', await auth())
      ).status,
    ).toBe(200);
    const after = await db.owner`SELECT id, status, erased_at FROM core.cv_documents
      WHERE user_id = ${SEEKER} ORDER BY id`;
    expect(after).toEqual(before);
    const erasedAudits = await db.owner`SELECT 1 FROM audit.events
      WHERE entity_id = ${uploadedId} AND action = 'cv.erased'`;
    expect(erasedAudits.length).toBe(1);
  });

  it('audit records the outcome without any CV content, and only minimal metadata remains', async () => {
    const entries = await db.owner<{ action: string; payload: unknown }[]>`
      SELECT action, payload FROM audit.events WHERE action LIKE 'cv.eras%' OR action = 'consent.withdrawn'`;
    expect(entries.map((e) => e.action)).toEqual(
      expect.arrayContaining(['consent.withdrawn', 'cv.erased']),
    );
    expect(JSON.stringify(entries)).not.toContain(MARKER);
    const [erased] = await db.owner<Record<string, unknown>[]>`
      SELECT stored_bytes, status_reason, erased_at FROM core.cv_documents WHERE id = ${uploadedId}`;
    expect(erased).toMatchObject({ stored_bytes: null, status_reason: null });
    expect(erased!.erased_at).toBeInstanceOf(Date);
    const [payload] = (await auditFor(uploadedId)).filter((a) => a.action === 'cv.erased');
    expect(payload!.payload).toMatchObject({
      artifactsDeleted: 1 + derivedArtifactKeys(uploadedId).length,
      aiJobsCancelled: 1,
      onBehalfOf: SEEKER,
      policy: 'proposed-cv-erasure-on-withdrawal-v1',
    });
  });

  it('no session can move an erased document anywhere', async () => {
    await expect(
      system((tx) => tx`UPDATE core.cv_documents SET status = 'parsing' WHERE id = ${uploadedId}`),
    ).rejects.toThrow(/not allowed/);
  });
});
