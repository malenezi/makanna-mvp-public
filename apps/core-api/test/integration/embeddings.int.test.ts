import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OutboxMessage } from '../../src/common/outbox/outbox';
import { signRequest } from '../../src/common/security/service-signature';
import { withContext } from '../../src/db/tenant';
import {
  AiJobsService,
  EMBEDDING_DIMENSIONS,
  SKILL_PAGE_SIZE,
  SkillEmbeddingService,
  taxonomySubject,
} from '../../src/modules/matching';
import { ReferenceImporter, type TaxonomyDataset } from '../../src/modules/reference-data';
import { workerHandlers } from '../../src/worker-handlers';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { TENANT_FIXTURES } from './tenant-fixtures';

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const SEEKER = randomUUID();
const OTHER = randomUUID();
const A = randomUUID();
const B = randomUUID();
const HR_A = randomUUID();
const TITLE = 'محاسب أول';

/** A synthetic unit vector: 1 at position i. */
const unit = (i: number) => {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  v[i] = 1;
  return v;
};

describe.skipIf(!hasDb)(
  'embeddings of profiles and vacancies (T-05-07, A04, C4.1, C7.2, BR-05)',
  () => {
    let db: TestDb;
    let app: INestApplication;
    let kit: TokenKit;
    let jobs: AiJobsService;
    let handlers: ReturnType<typeof workerHandlers>;
    const versions: Record<string, number> = {};

    beforeAll(async () => {
      process.env.AI_SERVICE_SECRET = VECTOR_KEY;
      db = await openTestDb();
      kit = await tokenKit();
      const published =
        await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE status = 'published'`;
      if (published.length === 0) {
        const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
        d.version.code = `emb-test-${randomUUID().slice(0, 8)}`;
        await new ReferenceImporter().import(db.owner, d, { publish: true });
      }
      for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
        versions[r.purpose_code] = r.version;
      await TENANT_FIXTURES['core.establishments']!.insert(db.owner, A);
      await TENANT_FIXTURES['core.establishments']!.insert(db.owner, B);
      app = await buildApp(kit.verifier, db.app);
      jobs = app.get(AiJobsService);
      handlers = workerHandlers(app);
    });
    afterAll(async () => {
      await app?.close();
      await db?.close();
      delete process.env.AI_SERVICE_SECRET;
    });

    const http = () => request(app.getHttpServer());
    const bearer = async (sub: string, roles = ['seeker'], est?: string) =>
      `Bearer ${await kit.sign(claims(sub, roles, est))}`;
    const hrA = () => bearer(HR_A, ['employer_hr'], A);
    const message = (topic: string, payload: Record<string, unknown>): OutboxMessage => ({
      id: randomUUID(),
      topic,
      payload,
      establishmentId: null,
      attempts: 0,
    });
    const signed = (method: 'GET' | 'PUT', path: string, body?: unknown) => {
      const raw = body === undefined ? '' : JSON.stringify(body);
      const req = method === 'GET' ? http().get(path) : http().put(path);
      const r = req.set('X-Makanna-Signature', signRequest(VECTOR_KEY, method, path, raw));
      return body === undefined ? r : r.set('Content-Type', 'application/json').send(raw);
    };
    const job = (id: string) => `/api/v1/internal/ai-jobs/${id}`;
    const vectorBody = (inputHash: string, i = 0, over: Record<string, unknown> = {}) => ({
      inputHash,
      model: 'BAAI/bge-m3',
      modelVersion: '5617a9f61b028005a4858fdac845db406aefb181',
      provider: 'local-onnx',
      inputFormat: 'embedding-input-v1',
      maskingVersion: 'rules-v2',
      dimensions: EMBEDDING_DIMENSIONS,
      vector: unit(i),
      ...over,
    });
    const audits = async (id: string) =>
      db.owner<
        {
          action: string;
          actor_role: string;
          payload: Record<string, unknown>;
          model_version: string | null;
        }[]
      >`
      SELECT action, actor_role, payload, model_version FROM audit.events
      WHERE entity_id = ${id} AND action LIKE '%embedding%' ORDER BY chain_seq`;
    const openJobs = async (subject: string, type: string) =>
      db.owner<{ id: string; status: string }[]>`
      SELECT id, status FROM core.ai_jobs WHERE subject_id = ${subject} AND type = ${type} ORDER BY created_at`;

    async function consent(user: string, purpose: string, granted = true) {
      const res = await http()
        .post('/api/v1/me/consents')
        .set('Authorization', await bearer(user))
        .send({ decisions: [{ purpose, version: versions[purpose], granted }] });
      expect(res.status).toBeLessThan(300);
    }
    async function confirmSkills(user: string, skills: string[]) {
      const s = await bearer(user);
      await http().patch('/api/v1/me/profile').set('Authorization', s).send({ city: 'الرياض' });
      expect(
        (await http().put('/api/v1/me/skills').set('Authorization', s).send({ skills })).status,
      ).toBe(200);
      expect((await http().post('/api/v1/me/skills/confirm').set('Authorization', s)).status).toBe(
        200,
      );
    }

    describe('seeker profile', () => {
      let jobId: string;
      let hash: string;

      it('is not embedded without matching consent, even with confirmed skills (BR-05)', async () => {
        await confirmSkills(SEEKER, ['acc.recon', 'acc.gl']);
        await handlers['candidate.skills_changed']!(
          message('candidate.skills_changed', { userId: SEEKER }),
        );
        expect(await openJobs(SEEKER, 'embed_profile')).toEqual([]);
      });

      it('a matching grant requests one job; the input is the confirmed skills labels only', async () => {
        await consent(SEEKER, 'matching');
        await handlers['consent.granted']!(
          message('consent.granted', { userId: SEEKER, purpose: 'matching' }),
        );
        const open = await openJobs(SEEKER, 'embed_profile');
        expect(open).toHaveLength(1);
        jobId = open[0]!.id;
        expect(
          (
            await signed('GET', `${job(jobId)}/profile-embedding-input`).unset(
              'X-Makanna-Signature',
            )
          ).status,
        ).toBe(401);
        await jobs.markDispatched(jobId);
        const inp = await signed('GET', `${job(jobId)}/profile-embedding-input`);
        expect(inp.status).toBe(200);
        expect(inp.body.subjectType).toBe('candidate');
        expect(inp.body.inputHash).toMatch(/^[0-9a-f]{64}$/);
        expect(inp.body.segments.map((s: { kind: string }) => s.kind)).toEqual(['skill', 'skill']);
        expect(inp.body.segments.map((s: { ar: string }) => s.ar).sort()).toEqual(
          ['التسويات البنكية', 'المحاسبة العامة'].sort(),
        );
        // No identifier or free text: only reference labels.
        expect(JSON.stringify(inp.body)).not.toContain('الرياض');
        hash = inp.body.inputHash as string;
      });

      it('stores a valid vector with its model, refuses one made from another input or malformed', async () => {
        const put = (b: unknown) => signed('PUT', `${job(jobId)}/profile-embedding`, b);
        expect((await put(vectorBody('b'.repeat(64)))).status).toBe(409);
        expect((await put(vectorBody(hash, 0, { dimensions: 768 }))).status).toBe(400);
        expect((await put(vectorBody(hash, 0, { vector: unit(0).map((x) => x * 3) }))).status).toBe(
          400,
        );
        const ok = await put(vectorBody(hash, 0));
        expect(ok.status).toBe(200);
        const rows = await db.owner<{ model: string; input_hash: string; job_id: string }[]>`
        SELECT model, input_hash, job_id FROM core.candidate_embeddings WHERE user_id = ${SEEKER}`;
        expect(rows).toEqual([{ model: 'BAAI/bge-m3', input_hash: hash, job_id: jobId }]);
        const a = await audits(SEEKER);
        expect(a.map((x) => x.action)).toEqual([
          'candidate.embedding_requested',
          'candidate.embedding_stored',
        ]);
        expect(a[1]!.actor_role).toBe('system');
        expect(a[1]!.model_version).toContain('local-onnx:BAAI/bge-m3@5617a9f');
        expect(JSON.stringify(a)).not.toMatch(/\[0,0,|"vector"/);
      });

      it('another person never sees the vector (row-level security)', async () => {
        const seen = await withContext(
          db.app,
          { userId: OTHER, role: 'seeker', establishmentId: null },
          (tx) => tx`SELECT 1 FROM core.candidate_embeddings`,
        );
        expect(seen).toHaveLength(0);
        const own = await withContext(
          db.app,
          { userId: SEEKER, role: 'seeker', establishmentId: null },
          (tx) => tx`SELECT 1 FROM core.candidate_embeddings`,
        );
        expect(own).toHaveLength(1);
        await expect(
          withContext(db.app, { userId: OTHER, role: 'seeker', establishmentId: null }, (tx) =>
            tx.unsafe(`INSERT INTO core.candidate_embeddings (user_id, model, model_version, provider,
            input_format, input_hash, embedding, job_id)
            VALUES ('${SEEKER}', 'm', 'v', 'p', 'f', '${'c'.repeat(64)}', '[${unit(1).join(',')}]', gen_random_uuid())`),
          ),
        ).rejects.toThrow();
      });

      it('the HNSW index serves nearest-neighbour search by cosine distance', async () => {
        const plan = await db.owner.begin(async (tx) => {
          await tx`SET LOCAL enable_seqscan = off`;
          return tx.unsafe(`EXPLAIN SELECT user_id FROM core.candidate_embeddings
          ORDER BY embedding <=> '[${unit(0).join(',')}]' LIMIT 5`);
        });
        expect(JSON.stringify(plan)).toContain('candidate_embeddings_hnsw');
      });

      it('a skill edit after the release makes the late vector stale and refused', async () => {
        await handlers['candidate.skills_changed']!(
          message('candidate.skills_changed', { userId: SEEKER }),
        );
        const [, second] = await openJobs(SEEKER, 'embed_profile');
        expect(second).toBeDefined();
        await jobs.markDispatched(second!.id);
        const inp = await signed('GET', `${job(second!.id)}/profile-embedding-input`);
        expect(inp.status).toBe(200);
        const s = await bearer(SEEKER);
        await http()
          .put('/api/v1/me/skills')
          .set('Authorization', s)
          .send({ skills: ['acc.recon'] });
        // Not confirmed any more: no input, the vector is refused.
        const late = await signed(
          'PUT',
          `${job(second!.id)}/profile-embedding`,
          vectorBody(inp.body.inputHash as string, 2),
        );
        expect(late.status).toBe(409);
        expect(late.body.code).toBe('EMBEDDING_NOT_ALLOWED');
      });

      it('a matching withdrawal deletes every vector and cancels open jobs, audited with counts (C7.2)', async () => {
        await http()
          .post('/api/v1/me/skills/confirm')
          .set('Authorization', await bearer(SEEKER));
        await handlers['candidate.skills_changed']!(
          message('candidate.skills_changed', { userId: SEEKER }),
        );
        const open = (await openJobs(SEEKER, 'embed_profile')).filter((j) => j.status === 'queued');
        expect(open).toHaveLength(1);
        const w = await http()
          .post('/api/v1/me/consents/matching/withdraw')
          .set('Authorization', await bearer(SEEKER));
        expect(w.status).toBeLessThan(300);
        await handlers['consent.withdrawn']!(
          message('consent.withdrawn', { userId: SEEKER, purpose: 'matching' }),
        );
        expect(
          await db.owner`SELECT 1 FROM core.candidate_embeddings WHERE user_id = ${SEEKER}`,
        ).toHaveLength(0);
        expect(
          (await openJobs(SEEKER, 'embed_profile')).filter((j) =>
            ['queued', 'dispatched'].includes(j.status),
          ),
        ).toEqual([]);
        const purged = (await audits(SEEKER)).filter(
          (x) => x.action === 'candidate.embeddings_purged',
        );
        expect(purged.length).toBeGreaterThanOrEqual(1);
        expect(purged[0]!.payload).toMatchObject({ reason: 'consent_withdrawn', vectors: 1 });
        // The cancelled job can no longer fetch input or store a vector.
        expect((await signed('GET', `${job(open[0]!.id)}/profile-embedding-input`)).status).toBe(
          409,
        );
        // A repeated delivery is harmless.
        await handlers['consent.withdrawn']!(
          message('consent.withdrawn', { userId: SEEKER, purpose: 'matching' }),
        );
      });

      it('a profile job id never opens the vacancy routes, and unknown ids are 404', async () => {
        const [j] = await openJobs(SEEKER, 'embed_profile');
        expect((await signed('GET', `${job(j!.id)}/vacancy-embedding-input`)).status).toBe(404);
        expect((await signed('GET', `${job(randomUUID())}/profile-embedding-input`)).status).toBe(
          404,
        );
        expect((await signed('GET', `${job('nope')}/profile-embedding-input`)).status).toBe(404);
      });
    });

    describe('vacancy', () => {
      let vacancyId: string;
      let jobId: string;
      const v = (suffix = '') => `/api/v1/vacancies/${vacancyId}${suffix}`;

      it('a draft vacancy is not embedded; publishing a confirmed one requests a job', async () => {
        const h = await hrA();
        const created = await http()
          .post('/api/v1/vacancies')
          .set('Authorization', h)
          .set('Idempotency-Key', randomUUID())
          .send({
            title: TITLE,
            description:
              'نبحث عن محاسب لإعداد القيود اليومية والتسويات البنكية الشهرية وإعداد القوائم المالية والإقرارات الضريبية، مع خبرة في أنظمة تخطيط الموارد.',
            city: 'الرياض',
            contractType: 'full_time',
            experienceMin: 2,
          });
        expect(created.status).toBe(201);
        vacancyId = created.body.id as string;
        await handlers['vacancy.ready_for_matching']!(
          message('vacancy.ready_for_matching', { vacancyId }),
        );
        expect(await openJobs(vacancyId, 'embed_vacancy')).toEqual([]);
        await http()
          .put(v('/classification'))
          .set('Authorization', h)
          .send({ occupationCode: 'acc.accountant' });
        await http()
          .put(v('/skills'))
          .set('Authorization', h)
          .send({
            skills: [
              { code: 'acc.gl', importance: 'required', source: 'added' },
              { code: 'acc.recon', importance: 'preferred', source: 'added' },
            ],
          });
        expect((await http().post(v('/confirm')).set('Authorization', h)).status).toBe(200);
        expect((await http().post(v('/publish')).set('Authorization', h)).status).toBe(200);
        const [ready] = await db.owner<{ payload: Record<string, unknown> }[]>`
        SELECT payload FROM outbox.messages WHERE topic = 'vacancy.ready_for_matching'
          AND payload->>'vacancyId' = ${vacancyId}`;
        await handlers['vacancy.ready_for_matching']!(
          message('vacancy.ready_for_matching', ready!.payload),
        );
        const open = await openJobs(vacancyId, 'embed_vacancy');
        expect(open).toHaveLength(1);
        jobId = open[0]!.id;
      });

      it('releases occupation, skills and the title for masking; stores the vector in the tenant', async () => {
        await jobs.markDispatched(jobId);
        const inp = await signed('GET', `${job(jobId)}/vacancy-embedding-input`);
        expect(inp.status).toBe(200);
        expect(inp.body.segments.map((s: { kind: string }) => s.kind).sort()).toEqual([
          'occupation',
          'skill',
          'skill',
          'title',
        ]);
        expect(inp.body.segments).toContainEqual({ kind: 'title', ar: TITLE, en: '' });
        expect((await signed('GET', `${job(jobId)}/profile-embedding-input`)).status).toBe(404);
        const put = await signed(
          'PUT',
          `${job(jobId)}/vacancy-embedding`,
          vectorBody(inp.body.inputHash as string, 5),
        );
        expect(put.status).toBe(200);
        const [row] = await db.owner<{ establishment_id: string }[]>`
        SELECT establishment_id FROM core.vacancy_embeddings WHERE vacancy_id = ${vacancyId}`;
        expect(row!.establishment_id).toBe(A);
        const forB = await withContext(
          db.app,
          { userId: randomUUID(), role: 'employer_hr', establishmentId: B },
          (tx) => tx`SELECT 1 FROM core.vacancy_embeddings WHERE vacancy_id = ${vacancyId}`,
        );
        expect(forB).toHaveLength(0);
        expect((await audits(vacancyId)).map((x) => x.action)).toEqual([
          'vacancy.embedding_requested',
          'vacancy.embedding_stored',
        ]);
      });

      it('closing the vacancy deletes its vectors (and a late vector is refused)', async () => {
        const h = await hrA();
        await handlers['vacancy.ready_for_matching']!(
          message('vacancy.ready_for_matching', { vacancyId }),
        );
        const pending = (await openJobs(vacancyId, 'embed_vacancy')).find(
          (j) => j.status === 'queued',
        );
        expect(pending).toBeDefined();
        await jobs.markDispatched(pending!.id);
        const inp = await signed('GET', `${job(pending!.id)}/vacancy-embedding-input`);
        expect(inp.status).toBe(200);
        const closed = await http()
          .post(v('/close'))
          .set('Authorization', h)
          .send({ reason: 'شُغلت الوظيفة' });
        expect(closed.body.status).toBe('closed');
        expect(
          (
            await signed(
              'PUT',
              `${job(pending!.id)}/vacancy-embedding`,
              vectorBody(inp.body.inputHash as string, 6),
            )
          ).status,
        ).toBe(409);
        await handlers['vacancy.closed']!(message('vacancy.closed', { vacancyId }));
        expect(
          await db.owner`SELECT 1 FROM core.vacancy_embeddings WHERE vacancy_id = ${vacancyId}`,
        ).toHaveLength(0);
        const purged = (await audits(vacancyId)).find(
          (x) => x.action === 'vacancy.embeddings_purged',
        );
        expect(purged?.payload).toMatchObject({ vectors: 1 });
      });
    });

    describe('reference skills', () => {
      let jobId: string;
      let version: string;

      it('a published version gets one job; pages carry labels only, ordered by code', async () => {
        const [v] = await db.owner<{ code: string }[]>`
          SELECT code FROM ref.taxonomy_versions WHERE status = 'published'`;
        version = v!.code;
        const svc = app.get(SkillEmbeddingService);
        // Another version's event is ignored; the worker's start-up check requests one job.
        await handlers['taxonomy.version_published']!(
          message('taxonomy.version_published', { code: 'not-published' }),
        );
        expect(await openJobs(taxonomySubject(version), 'embed_skills')).toEqual([]);
        expect(await svc.ensureCurrent()).not.toBeNull();
        expect(await svc.ensureCurrent()).toBeNull();
        const open = await openJobs(taxonomySubject(version), 'embed_skills');
        expect(open).toHaveLength(1);
        jobId = open[0]!.id;
        await jobs.markDispatched(jobId);
        const p0 = await signed('GET', `${job(jobId)}/skill-embedding-input/0`);
        expect(p0.status).toBe(200);
        const [count] = await db.owner<{ n: number }[]>`
          SELECT count(*)::int AS n FROM ref.skills s
          JOIN ref.taxonomy_versions v ON v.id = s.version_id WHERE v.code = ${version}`;
        expect(p0.body).toMatchObject({
          taxonomyVersion: version,
          page: 0,
          pages: Math.ceil(count!.n / SKILL_PAGE_SIZE),
        });
        const codes = p0.body.items.map((i: { code: string }) => i.code);
        expect(codes).toEqual([...codes].sort());
        expect(Object.keys(p0.body.items[0]).sort()).toEqual(['ar', 'code', 'en']);
        expect((await signed('GET', `${job(jobId)}/skill-embedding-input/99`)).status).toBe(404);
        expect((await signed('GET', `${job(jobId)}/skill-embedding-input/x`)).status).toBe(400);
      });

      it('stores one vector per skill of the page; refuses a stale hash, a missing or foreign code', async () => {
        const p0 = (await signed('GET', `${job(jobId)}/skill-embedding-input/0`)).body as {
          inputHash: string;
          items: { code: string }[];
        };
        const meta: Record<string, unknown> = vectorBody(p0.inputHash);
        delete meta.vector;
        const batch = (over: Record<string, unknown> = {}, items = p0.items) => ({
          ...meta,
          items: items.map((it, i) => ({ code: it.code, vector: unit(i) })),
          ...over,
        });
        const put = (b: unknown) => signed('PUT', `${job(jobId)}/skill-embeddings/0`, b);
        expect((await put(batch({ inputHash: 'd'.repeat(64) }))).status).toBe(409);
        expect((await put(batch({}, p0.items.slice(1)))).status).toBe(400);
        const foreign = batch();
        foreign.items[0] = { code: 'made.up', vector: unit(0) };
        expect((await put(foreign)).status).toBe(400);
        const ok = await put(batch());
        expect(ok.status).toBe(200);
        expect(ok.body).toEqual({ stored: p0.items.length });
        const [rows] = await db.owner<{ n: number }[]>`
          SELECT count(*)::int AS n FROM core.skill_embeddings WHERE taxonomy_version = ${version}`;
        expect(rows!.n).toBe(p0.items.length);
        const [a] = await db.owner<{ model_version: string }[]>`
          SELECT model_version FROM audit.events
          WHERE action = 'taxonomy.skill_embeddings_stored' AND entity_id = ${version}`;
        expect(a!.model_version).toContain('local-onnx:BAAI/bge-m3');
      });

      it('every role reads skill vectors; only system jobs write them', async () => {
        const seen = await withContext(
          db.app,
          { userId: randomUUID(), role: 'employer_hr', establishmentId: A },
          (tx) => tx`SELECT 1 FROM core.skill_embeddings LIMIT 1`,
        );
        expect(seen).toHaveLength(1);
        const updated = await withContext(
          db.app,
          { userId: randomUUID(), role: 'seeker', establishmentId: null },
          (tx) => tx`UPDATE core.skill_embeddings SET provider = 'x' RETURNING 1`,
        );
        expect(updated).toHaveLength(0);
        await expect(
          withContext(
            db.app,
            { userId: randomUUID(), role: 'platform_admin', establishmentId: null },
            (tx) =>
              tx.unsafe(`INSERT INTO core.skill_embeddings (taxonomy_version, skill_code, model,
                model_version, provider, input_format, input_hash, embedding, job_id)
                VALUES ('x', 'y', 'm', 'v', 'p', 'f', '${'e'.repeat(64)}',
                '[${unit(1).join(',')}]', gen_random_uuid())`),
          ),
        ).rejects.toThrow();
      });

      it('a superseded job can no longer read pages, nor open other routes', async () => {
        await app.get(SkillEmbeddingService).request(version);
        expect((await signed('GET', `${job(jobId)}/skill-embedding-input/0`)).status).toBe(409);
        expect((await signed('GET', `${job(jobId)}/profile-embedding-input`)).status).toBe(404);
      });
    });
  },
);
