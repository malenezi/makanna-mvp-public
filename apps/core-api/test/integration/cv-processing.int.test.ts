import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OutboxMessage } from '../../src/common/outbox/outbox';
import { signRequest, verifyRequest } from '../../src/common/security/service-signature';
import { withContext } from '../../src/db/tenant';
import { CvProcessingService } from '../../src/modules/candidates';
import { fingerprint, nameFingerprints } from '../../src/modules/candidates/domain/cv-processing';
import { AiDispatcher, AiJobsService } from '../../src/modules/matching';
import { workerHandlers } from '../../src/worker-handlers';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SEEKER = randomUUID();
const OTHER = randomUUID();
const PDF = 'application/pdf';
const STORE = mkdtempSync(join(tmpdir(), 'mk-processing-'));
const fakePdf = Buffer.from('%PDF-1.7\n% synthetic CV for processing tests\n%%EOF\n');
const NAME = 'سارة التجريبية';
const EMAIL = 'sara.synthetic@example.test';

describe.skipIf(!hasDb)(
  'CV processing between core and the AI service (T-06-02, C2.4, BR-05)',
  () => {
    let db: TestDb;
    let app: INestApplication;
    let kit: TokenKit;
    let cv: CvProcessingService;
    let jobs: AiJobsService;
    let handlers: ReturnType<typeof workerHandlers>;
    const versions: Record<string, number> = {};

    beforeAll(async () => {
      process.env.AI_SERVICE_SECRET = VECTOR_KEY;
      process.env.DEV_STORAGE_DIR = STORE;
      db = await openTestDb();
      kit = await tokenKit();
      for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
        versions[r.purpose_code] = r.version;
      app = await buildApp(kit.verifier, db.app);
      cv = app.get(CvProcessingService);
      jobs = app.get(AiJobsService);
      handlers = workerHandlers(app);
      for (const user of [SEEKER, OTHER]) {
        const auth = await bearer(user);
        await http()
          .post('/api/v1/me/consents')
          .set('Authorization', auth)
          .send({
            decisions: [
              { purpose: 'cv_processing', version: versions.cv_processing, granted: true },
            ],
          });
      }
      await http()
        .patch('/api/v1/me/profile')
        .set('Authorization', await bearer(SEEKER))
        .send({ fullName: NAME, email: EMAIL });
    });
    afterAll(async () => {
      await app?.close();
      await db?.close();
      delete process.env.AI_SERVICE_SECRET;
      delete process.env.DEV_STORAGE_DIR;
    });

    const http = () => request(app.getHttpServer());
    const bearer = async (user: string) => `Bearer ${await kit.sign(claims(user, ['seeker']))}`;
    const message = (topic: string, payload: Record<string, unknown>): OutboxMessage => ({
      id: randomUUID(),
      topic,
      payload,
      establishmentId: null,
      attempts: 0,
    });

    /** Uploads a synthetic CV for `user`; returns the document id once it waits for its scan. */
    async function upload(user: string): Promise<string> {
      const auth = await bearer(user);
      const res = await http()
        .post('/api/v1/me/cv/uploads')
        .set('Authorization', auth)
        .send({ fileName: 'cv.pdf', contentType: PDF, size: fakePdf.length });
      const id = res.body.document.id as string;
      await http()
        .put(new URL(res.body.upload.url as string).pathname)
        .set('Content-Type', PDF)
        .send(fakePdf);
      const done = await http().post(`/api/v1/me/cv/${id}/complete`).set('Authorization', auth);
      expect(done.body.status).toBe('scan_pending');
      return id;
    }
    const doc = async (id: string) => {
      const [d] = await db.owner<
        {
          status: string;
          status_reason: string | null;
          processing_job_id: string | null;
          processing_attempts: number;
          processing_error: string | null;
          extraction_quality: Record<string, unknown> | null;
          extraction_provenance: Record<string, unknown> | null;
        }[]
      >`SELECT status, status_reason, processing_job_id, processing_attempts, processing_error,
        extraction_quality, extraction_provenance FROM core.cv_documents WHERE id = ${id}`;
      return d!;
    };
    const audits = async (id: string) =>
      db.owner<{ action: string; actor_role: string; payload: Record<string, unknown> }[]>`
      SELECT action, actor_role, payload FROM audit.events WHERE entity_id = ${id} ORDER BY chain_seq`;

    const inputPath = (job: string) => `/api/v1/internal/ai-jobs/${job}/cv-input`;
    const artifactsPath = (job: string) => `/api/v1/internal/ai-jobs/${job}/cv-artifacts`;
    const resultPath = (job: string) => `/api/v1/internal/ai-jobs/${job}/result`;
    const getInput = (job: string, sign = true) => {
      const r = http().get(inputPath(job));
      return sign
        ? r.set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'GET', inputPath(job), ''))
        : r;
    };
    const putArtifacts = (job: string, body: unknown) => {
      const raw = JSON.stringify(body);
      return http()
        .put(artifactsPath(job))
        .set('Content-Type', 'application/json')
        .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'PUT', artifactsPath(job), raw))
        .send(raw);
    };
    /** Posts the AI service's signed result, then lets the worker apply it as it would from the outbox. */
    async function finish(job: string, outcome: Record<string, unknown>) {
      await jobs.markDispatched(job);
      const raw = JSON.stringify({
        jobId: job,
        type: 'process_cv',
        versions: { ingestion: 'a01-v1', scanner: 'eicar-only-dev', scanTrust: 'development-only' },
        ...outcome,
      });
      const res = await http()
        .post(resultPath(job))
        .set('Content-Type', 'application/json')
        .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'POST', resultPath(job), raw))
        .send(raw);
      expect(res.status).toBe(200);
      await handlers['ai_job.completed']!(
        message('ai_job.completed', { jobId: job, type: 'process_cv' }),
      );
    }
    const artifacts = {
      text: 'سارة التجريبية محاسبة',
      offsets: Array.from({ length: 'سارة التجريبية محاسبة'.length }, (_, i) => i),
      masked: '[PERSON_1] محاسبة',
      maskingVersion: 'rules-v2',
      maskedEntities: { PERSON: 1 },
    };
    const provenance = {
      scanner: 'eicar-only-dev',
      scanTrust: 'development-only',
      inputSha256: 'ab'.repeat(32),
      format: 'pdf',
    };
    const derived = (id: string, name: string) => join(STORE, 'derived', 'cv', id, name);

    let docId: string;
    let jobId: string;
    it('a verified upload starts one processing job while consent stands', async () => {
      docId = await upload(SEEKER);
      await handlers['cv.uploaded']!(message('cv.uploaded', { documentId: docId, userId: SEEKER }));
      const d = await doc(docId);
      expect(d).toMatchObject({
        status: 'scan_pending',
        processing_attempts: 1,
        processing_error: null,
      });
      jobId = d.processing_job_id!;
      const [j] = await db.owner<{ type: string; status: string; user_id: string }[]>`
      SELECT type, status, user_id FROM core.ai_jobs WHERE id = ${jobId}`;
      expect(j).toEqual({ type: 'process_cv', status: 'queued', user_id: SEEKER });
      // Delivered twice (at least once delivery): still one job.
      expect(await cv.requestProcessing(docId, SEEKER)).toBeNull();
      // Another person cannot start processing someone else's document.
      expect(await cv.requestProcessing(docId, OTHER)).toBeNull();
      const a = (await audits(docId)).find((e) => e.action === 'cv.processing_requested');
      expect(a).toMatchObject({ actor_role: 'system', payload: { jobId, attempt: 1 } });
    });

    it('releases the file and the owner identifiers only on a signed call for the current job', async () => {
      expect((await getInput(jobId, false)).status).toBe(401);
      const user = await http()
        .get(inputPath(jobId))
        .set('Authorization', await bearer(SEEKER));
      expect(user.status).toBe(401);
      expect((await getInput(randomUUID())).status).toBe(404);
      expect((await getInput('not-a-uuid')).status).toBe(404);

      const res = await getInput(jobId);
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual([
        'content',
        'contentType',
        'documentId',
        'fingerprints',
      ]);
      expect(res.body).toMatchObject({
        documentId: docId,
        contentType: PDF,
        content: fakePdf.toString('base64'),
      });
      // Only keyed fingerprints of the name, its parts (D-23) and the email leave core, never the
      // values (doc 04 §8).
      const key = Buffer.from(res.body.fingerprints.key, 'base64');
      expect(key.length).toBe(32);
      expect(res.body.fingerprints.items).toEqual([
        ...nameFingerprints(key, NAME),
        fingerprint(key, 'EMAIL', EMAIL),
      ]);
      expect(res.body.fingerprints.items.length).toBeGreaterThan(2);
      expect(JSON.stringify(res.body)).not.toContain(NAME);
      expect(JSON.stringify(res.body)).not.toContain(EMAIL);
      // A fresh key for every release.
      const again = await getInput(jobId);
      expect(again.body.fingerprints.key).not.toBe(res.body.fingerprints.key);
      const a = (await audits(docId)).find((e) => e.action === 'cv.processing_input_released');
      expect(a!.payload).toEqual({
        jobId,
        knownIdentifiers: res.body.fingerprints.items.length,
      });
      const all = JSON.stringify(await audits(docId));
      expect(all).not.toContain(NAME);
      expect(all).not.toContain(EMAIL);
    });

    it('refuses a job that is not the document current job (409)', async () => {
      const stray = await withContext(
        db.app,
        { userId: SEEKER, role: 'system', establishmentId: null },
        (tx) =>
          jobs.create(tx, {
            type: 'process_cv',
            subjectType: 'cv_document',
            subjectId: docId,
            userId: SEEKER,
          }),
      );
      const res = await getInput(stray);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PROCESSING_NOT_ALLOWED');
      expect((await putArtifacts(stray, artifacts)).status).toBe(409);
    });

    it('validates and stores the derived artifacts privately, audited without text', async () => {
      const bad = await putArtifacts(jobId, { ...artifacts, offsets: [0] });
      expect(bad.status).toBe(400);
      const res = await putArtifacts(jobId, artifacts);
      expect(res.status).toBe(200);
      expect(readFileSync(derived(docId, 'text'), 'utf8')).toBe(artifacts.text);
      expect(readFileSync(derived(docId, 'masked'), 'utf8')).toBe(artifacts.masked);
      expect(JSON.parse(readFileSync(derived(docId, 'masking-report'), 'utf8'))).toEqual({
        version: 'rules-v2',
        entities: { PERSON: 1 },
      });
      const a = (await audits(docId)).find((e) => e.action === 'cv.artifacts_stored');
      expect(a!.payload).toEqual({
        jobId,
        chars: artifacts.text.length,
        maskingVersion: 'rules-v2',
        maskedEntities: { PERSON: 1 },
      });
      expect(JSON.stringify(await audits(docId))).not.toContain('محاسبة');
    });

    it('an extracted result moves the document through the scan to parsed, keeping only facts', async () => {
      await finish(jobId, {
        status: 'succeeded',
        result: {
          scan: 'clean',
          outcome: 'extracted',
          quality: { pages: 1, chars: 21, languages: ['ar'], sample: 'سارة' },
          provenance: { ...provenance, note: 'x'.repeat(500) },
          masking: { version: 'rules-v2', entities: { PERSON: 1 } },
        },
      });
      const d = await doc(docId);
      expect(d).toMatchObject({
        status: 'parsed',
        processing_error: null,
        extraction_quality: { pages: 1, chars: 21, languages: ['ar'] },
        extraction_provenance: provenance,
      });
      // T-06-02 SLA metric: upload time recorded, duration to the final outcome stored.
      const [sla] = await db.owner<{ uploaded: boolean; processing_ms: number | null }[]>`
        SELECT uploaded_at IS NOT NULL AS uploaded, processing_ms FROM core.cv_documents
        WHERE id = ${docId}`;
      expect(sla!.uploaded).toBe(true);
      expect(sla!.processing_ms).toBeGreaterThanOrEqual(0);
      expect(sla!.processing_ms).toBeLessThan(60_000);
      const actions = (await audits(docId)).map((e) => e.action);
      expect(actions).toEqual(expect.arrayContaining(['cv.scanned', 'cv.parsed']));
      const scanned = (await audits(docId)).find((e) => e.action === 'cv.scanned');
      expect(scanned!.payload).toEqual({
        jobId,
        scanner: 'eicar-only-dev',
        scanTrust: 'development-only',
      });
      // Applying the same result again changes nothing.
      await handlers['ai_job.completed']!(
        message('ai_job.completed', { jobId, type: 'process_cv' }),
      );
      expect((await audits(docId)).filter((e) => e.action === 'cv.parsed')).toHaveLength(1);
      // Once parsed, the AI service can neither read the file nor write artifacts.
      expect((await getInput(jobId)).status).toBe(409);
    });

    it('a replaced CV loses its derived text with its file', async () => {
      expect(existsSync(derived(docId, 'text'))).toBe(true);
      await upload(SEEKER);
      expect(existsSync(derived(docId, 'text'))).toBe(false);
      expect(existsSync(derived(docId, 'masked'))).toBe(false);
    });

    it('an infected file is removed at once and nothing derived remains', async () => {
      const id = await upload(SEEKER);
      const job = (await cv.requestProcessing(id, SEEKER))!;
      await finish(job, { status: 'succeeded', result: { scan: 'infected', provenance } });
      expect(await doc(id)).toMatchObject({
        status: 'infected',
        status_reason: 'malware_detected',
      });
      expect(existsSync(join(STORE, 'quarantine', 'cv', id))).toBe(false);
      expect((await audits(id)).map((e) => e.action)).toContain('cv.infected');
    });

    it('a result claiming text without stored artifacts does not parse the document (fail closed)', async () => {
      const id = await upload(SEEKER);
      const job = (await cv.requestProcessing(id, SEEKER))!;
      await finish(job, {
        status: 'succeeded',
        result: { scan: 'clean', outcome: 'extracted', provenance },
      });
      expect(await doc(id)).toMatchObject({
        status: 'scan_pending',
        processing_error: 'ARTIFACTS_UNAVAILABLE',
      });
    });

    it('a scanned PDF is marked unreadable as unsupported (OCR not built yet)', async () => {
      const id = await upload(SEEKER);
      const job = (await cv.requestProcessing(id, SEEKER))!;
      await finish(job, {
        status: 'succeeded',
        result: {
          scan: 'clean',
          outcome: 'unsupported_scanned',
          quality: { ocr: 'not_available' },
          provenance,
        },
      });
      expect(await doc(id)).toMatchObject({
        status: 'unreadable',
        status_reason: 'scanned_unsupported',
      });
    });

    it('a failure that nothing decided is retried after the wait, up to the limit; others stop', async () => {
      const id = await upload(SEEKER);
      const first = (await cv.requestProcessing(id, SEEKER))!;
      await finish(first, { status: 'failed', errorCode: 'SCAN_UNAVAILABLE' });
      expect(await doc(id)).toMatchObject({
        status: 'scan_pending',
        processing_error: 'SCAN_UNAVAILABLE',
      });
      expect(await cv.retryStalled(new Date())).toBe(0); // too soon
      const later = new Date(Date.now() + 10 * 60 * 1000);
      expect(await cv.retryStalled(later)).toBe(1);
      const d = await doc(id);
      expect(d.processing_attempts).toBe(2);
      expect(d.processing_job_id).not.toBe(first);
      await finish(d.processing_job_id!, { status: 'failed', errorCode: 'PROCESSING_NOT_ALLOWED' });
      expect(await cv.retryStalled(later)).toBe(0);
      const failed = (await audits(id)).filter((e) => e.action === 'cv.processing_failed');
      expect(failed.map((e) => e.payload.willRetry)).toEqual([true, false]);
      // The seeker sees that processing stopped instead of an endless scan.
      const mine = await http()
        .get('/api/v1/me/cv')
        .set('Authorization', await bearer(SEEKER));
      expect(mine.body.current).toMatchObject({
        id,
        status: 'scan_pending',
        statusReason: 'processing_stopped',
      });
    });

    it('retryable failures stop after the attempt limit', async () => {
      const id = await upload(SEEKER);
      const later = (n: number) => new Date(Date.now() + n * 10 * 60 * 1000);
      await finish((await cv.requestProcessing(id, SEEKER))!, {
        status: 'failed',
        errorCode: 'SCAN_UNAVAILABLE',
      });
      for (let i = 1; i <= 2; i++) {
        expect(await cv.retryStalled(later(i))).toBe(1);
        await finish((await doc(id)).processing_job_id!, {
          status: 'failed',
          errorCode: 'SCAN_UNAVAILABLE',
        });
      }
      expect(await doc(id)).toMatchObject({
        processing_attempts: 3,
        status_reason: 'processing_stopped',
      });
      expect(await cv.retryStalled(later(5))).toBe(0);
    });

    it('a refusal answer carries no fingerprint, file or identifier', async () => {
      const res = await getInput(randomUUID());
      expect(Object.keys(res.body).sort()).toEqual(
        ['code', 'instance', 'status', 'title', 'type'].sort(),
      );
      expect(JSON.stringify(res.body)).not.toMatch(/fingerprint|digest|content/i);
    });

    it('after a withdrawal the AI service gets nothing and its result changes nothing (BR-05)', async () => {
      const id = await upload(OTHER);
      const job = (await cv.requestProcessing(id, OTHER))!;
      const res = await http()
        .post('/api/v1/me/consents/cv_processing/withdraw')
        .set('Authorization', await bearer(OTHER));
      expect(res.status).toBe(200);
      expect((await getInput(job)).status).toBe(409);
      expect((await putArtifacts(job, artifacts)).status).toBe(409);
      expect(existsSync(derived(id, 'text'))).toBe(false);
      // No new job without consent.
      expect(await cv.requestProcessing(id, OTHER)).toBeNull();
      expect((await doc(id)).status).not.toBe('parsed');
    });

    it('refuses the input while the owner identifiers cannot be read (503, retryable)', async () => {
      const third = randomUUID();
      const auth = await bearer(third);
      await http()
        .post('/api/v1/me/consents')
        .set('Authorization', auth)
        .send({
          decisions: [{ purpose: 'cv_processing', version: versions.cv_processing, granted: true }],
        });
      await http().patch('/api/v1/me/profile').set('Authorization', auth).send({ fullName: NAME });
      await db.owner`UPDATE core.person_identity SET full_name_enc = ${Buffer.from('not a sealed value')}
      WHERE user_id = ${third}`;
      const id = await upload(third);
      const job = (await cv.requestProcessing(id, third))!;
      expect((await getInput(job)).status).toBe(503);
      expect((await audits(id)).map((e) => e.action)).not.toContain('cv.processing_input_released');
    });

    it('the dispatcher sends ids only, signed, and never sends a cancelled job', async () => {
      const received: Array<{ path: string; body: string; valid: boolean }> = [];
      let answer = 202;
      const server: Server = createServer((req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const sig = req.headers['x-makanna-signature'] as string;
          received.push({
            path: req.url!,
            body,
            valid: verifyRequest(VECTOR_KEY, sig, 'POST', req.url!, Buffer.from(body)),
          });
          res.writeHead(answer, { 'content-type': 'application/json' }).end('{}');
        });
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      process.env.AI_SERVICE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      try {
        const dispatcher = app.get(AiDispatcher);
        const id = await upload(SEEKER);
        const job = (await cv.requestProcessing(id, SEEKER))!;
        await handlers['ai_job.requested']!(message('ai_job.requested', { jobId: job }));
        expect(received).toEqual([
          {
            path: '/v1/jobs/process_cv',
            body: JSON.stringify({ jobId: job, payload: { documentId: id } }),
            valid: true,
          },
        ]);
        const [j] = await db.owner<
          { status: string }[]
        >`SELECT status FROM core.ai_jobs WHERE id = ${job}`;
        expect(j!.status).toBe('dispatched');
        // An AI service that refuses makes the relay retry later.
        answer = 503;
        await expect(dispatcher.dispatch(job)).rejects.toThrow();
        // A cancelled job is never sent.
        await db.owner`UPDATE core.ai_jobs SET status = 'cancelled' WHERE id = ${job}`;
        expect(await dispatcher.dispatch(job)).toBe('skipped');
        expect(received).toHaveLength(2);
      } finally {
        delete process.env.AI_SERVICE_URL;
        await new Promise((r) => server.close(r));
      }
    });

    describe('withdrawal, replacement and deletion while a job is open', () => {
      async function seekerWithConsent(): Promise<string> {
        const user = randomUUID();
        await http()
          .post('/api/v1/me/consents')
          .set('Authorization', await bearer(user))
          .send({
            decisions: [
              { purpose: 'cv_processing', version: versions.cv_processing, granted: true },
            ],
          });
        return user;
      }
      const withdraw = async (user: string) =>
        http()
          .post('/api/v1/me/consents/cv_processing/withdraw')
          .set('Authorization', await bearer(user));
      const jobStatus = async (job: string) =>
        (
          await db.owner<{ status: string; error_code: string | null }[]>`
          SELECT status, error_code FROM core.ai_jobs WHERE id = ${job}`
        )[0]!;
      const postResult = (job: string) => {
        const raw = JSON.stringify({
          jobId: job,
          type: 'process_cv',
          status: 'succeeded',
          result: { scan: 'clean', outcome: 'extracted', provenance },
          versions: { ingestion: 'a01-v1' },
        });
        return http()
          .post(resultPath(job))
          .set('Content-Type', 'application/json')
          .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'POST', resultPath(job), raw))
          .send(raw);
      };

      it('withdrawal with a queued job cancels it, and it is never sent', async () => {
        const user = await seekerWithConsent();
        const id = await upload(user);
        const job = (await cv.requestProcessing(id, user))!;
        expect((await withdraw(user)).status).toBe(200);
        expect(await jobStatus(job)).toEqual({
          status: 'cancelled',
          error_code: 'CONSENT_WITHDRAWN',
        });
        expect(await app.get(AiDispatcher).dispatch(job)).toBe('skipped');
      });

      it('withdrawal while the AI service is working refuses its artifacts and its result', async () => {
        const user = await seekerWithConsent();
        const id = await upload(user);
        const job = (await cv.requestProcessing(id, user))!;
        await jobs.markDispatched(job);
        expect((await getInput(job)).status).toBe(200);
        expect((await withdraw(user)).status).toBe(200);
        expect((await putArtifacts(job, artifacts)).status).toBe(409);
        expect((await postResult(job)).status).toBe(409);
        await cv.applyResult(job);
        expect((await doc(id)).status).not.toBe('parsed');
        expect(existsSync(derived(id, 'text'))).toBe(false);
      });

      it('withdrawal after the text was stored erases the derived text before any result', async () => {
        const user = await seekerWithConsent();
        const id = await upload(user);
        const job = (await cv.requestProcessing(id, user))!;
        await jobs.markDispatched(job);
        expect((await putArtifacts(job, artifacts)).status).toBe(200);
        expect(existsSync(derived(id, 'text'))).toBe(true);
        expect((await withdraw(user)).status).toBe(200);
        expect(existsSync(derived(id, 'text'))).toBe(false);
        expect(existsSync(derived(id, 'masked'))).toBe(false);
        expect((await postResult(job)).status).toBe(409);
        expect((await doc(id)).status).not.toBe('parsed');
      });

      it('replacing a CV during processing refuses the old job and cancels it', async () => {
        const user = await seekerWithConsent();
        const old = await upload(user);
        const job = (await cv.requestProcessing(old, user))!;
        await jobs.markDispatched(job);
        expect((await putArtifacts(job, artifacts)).status).toBe(200);
        await upload(user); // replaces `old`
        expect(existsSync(derived(old, 'text'))).toBe(false);
        expect((await getInput(job)).status).toBe(409);
        expect((await putArtifacts(job, artifacts)).status).toBe(409);
        expect(existsSync(derived(old, 'text'))).toBe(false);
        const [m] = await db.owner<{ payload: Record<string, unknown> }[]>`
          SELECT payload FROM outbox.messages WHERE topic = 'cv.replaced' AND payload->>'documentId' = ${old}`;
        await handlers['cv.replaced']!(message('cv.replaced', m!.payload));
        expect(await jobStatus(job)).toEqual({
          status: 'cancelled',
          error_code: 'DOCUMENT_REPLACED',
        });
        expect((await audits(old)).map((e) => e.action)).toContain('cv.processing_cancelled');
        await cv.applyResult(job);
        expect((await doc(old)).status).toBe('replaced');
      });

      it('deleting a CV during processing removes everything and cancels the job', async () => {
        const user = await seekerWithConsent();
        const id = await upload(user);
        const job = (await cv.requestProcessing(id, user))!;
        await jobs.markDispatched(job);
        expect((await putArtifacts(job, artifacts)).status).toBe(200);
        const del = await http()
          .delete(`/api/v1/me/cv/${id}`)
          .set('Authorization', await bearer(user));
        expect(del.status).toBe(200);
        expect(existsSync(derived(id, 'text'))).toBe(false);
        expect(existsSync(join(STORE, 'quarantine', 'cv', id))).toBe(false);
        await handlers['cv.deleted']!(message('cv.deleted', { documentId: id, userId: user }));
        expect(await jobStatus(job)).toEqual({
          status: 'cancelled',
          error_code: 'DOCUMENT_DELETED',
        });
        expect((await getInput(job)).status).toBe(409);
      });
    });
  },
);
