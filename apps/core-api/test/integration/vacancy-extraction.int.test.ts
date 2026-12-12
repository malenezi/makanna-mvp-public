import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OutboxMessage } from '../../src/common/outbox/outbox';
import { signRequest } from '../../src/common/security/service-signature';
import { AiJobsService } from '../../src/modules/matching';
import { ReferenceImporter, type TaxonomyDataset } from '../../src/modules/reference-data';
import { workerHandlers } from '../../src/worker-handlers';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { TENANT_FIXTURES } from './tenant-fixtures';

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const A = randomUUID();
const B = randomUUID();
const DELEGATE_A = randomUUID();
const DELEGATE_B = randomUUID();
const TITLE = 'محاسب حسابات دائنة';
const DESCRIPTION =
  'المتطلبات: خبرة في الحسابات الدائنة ويشترط إتقان التسويات البنكية.\nيفضل: معرفة بأنظمة ERP.\nلا يشترط الإلمام بضريبة القيمة المضافة.';

describe.skipIf(!hasDb)(
  'vacancy extraction suggestions (T-05-06, AI-03, C3.5, C3.6, BR-06, BR-08)',
  () => {
    let db: TestDb;
    let app: INestApplication;
    let kit: TokenKit;
    let jobs: AiJobsService;
    let handlers: ReturnType<typeof workerHandlers>;
    let taxonomy: string;

    beforeAll(async () => {
      process.env.AI_SERVICE_SECRET = VECTOR_KEY;
      db = await openTestDb();
      kit = await tokenKit();
      const published = await db.owner<{ code: string }[]>`
      SELECT code FROM ref.taxonomy_versions WHERE status = 'published'`;
      if (published.length === 0) {
        const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
        d.version.code = `vx-test-${randomUUID().slice(0, 8)}`;
        await new ReferenceImporter().import(db.owner, d, { publish: true });
        taxonomy = d.version.code;
      } else taxonomy = published[0]!.code;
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
    const as = async (sub: string, roles: string[], est?: string) =>
      `Bearer ${await kit.sign(claims(sub, roles, est))}`;
    const delegateA = () => as(DELEGATE_A, ['employer_delegate'], A);
    const delegateB = () => as(DELEGATE_B, ['employer_delegate'], B);
    const message = (topic: string, payload: Record<string, unknown>): OutboxMessage => ({
      id: randomUUID(),
      topic,
      payload,
      establishmentId: null,
      attempts: 0,
    });
    const audits = async (id: string) =>
      db.owner<{ action: string; actor_role: string; payload: Record<string, unknown> }[]>`
      SELECT action, actor_role, payload FROM audit.events WHERE entity_id = ${id} ORDER BY chain_seq`;
    const signed = (method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown) => {
      const raw = body === undefined ? '' : JSON.stringify(body);
      const req =
        method === 'GET'
          ? http().get(path)
          : method === 'PUT'
            ? http().put(path)
            : http().post(path);
      const r = req.set('X-Makanna-Signature', signRequest(VECTOR_KEY, method, path, raw));
      return body === undefined ? r : r.set('Content-Type', 'application/json').send(raw);
    };
    const input = (job: string) => signed('GET', `/api/v1/internal/ai-jobs/${job}/vacancy-input`);
    const put = (job: string, body: unknown) =>
      signed('PUT', `/api/v1/internal/ai-jobs/${job}/vacancy-suggestions`, body);

    async function vacancy(description = DESCRIPTION): Promise<string> {
      const res = await http()
        .post('/api/v1/vacancies')
        .set('Authorization', await delegateA())
        .set('Idempotency-Key', randomUUID())
        .send({ title: TITLE, description });
      expect(res.status).toBe(201);
      return res.body.id as string;
    }
    async function requestExtraction(id: string, auth?: string) {
      return http()
        .post(`/api/v1/vacancies/${id}/extraction`)
        .set('Authorization', auth ?? (await delegateA()))
        .set('Idempotency-Key', randomUUID());
    }
    const span = (term: string, description = DESCRIPTION) => {
      const start = description.indexOf(term);
      expect(start).toBeGreaterThanOrEqual(0);
      return { start, end: start + term.length };
    };
    const ev = (term: string, over: Record<string, unknown> = {}) => ({
      mode: 'explicit',
      kind: 'label',
      term,
      part: 'description',
      ...span(term),
      section: 'required',
      cue: null,
      context: `…${term}…`,
      flags: [],
      ...over,
    });
    const suggestions = (version: number, over: Record<string, unknown> = {}) => ({
      vacancyVersion: version,
      maskingVersion: 'rules-v2',
      maskedEntities: { EMAIL: 1, PHONE: 1 },
      extractor: 'vacancy-lexical-v1',
      lexicon: 'lexicon-dev-sample-v0.2',
      taxonomyVersion: taxonomy,
      thresholds: { reviewBelow: 0.75, suggestMin: 0.5 },
      limitations: ['lexical_matching_only', 'sample_taxonomy'],
      skills: [
        {
          skill: 'acc.ap',
          mode: 'explicit',
          confidence: 0.9,
          status: 'suggested',
          importance: 'required',
          importanceBasis: 'section',
          flags: [],
          evidence: [ev('الحسابات الدائنة')],
        },
        {
          skill: 'acc.recon',
          mode: 'explicit',
          confidence: 0.9,
          status: 'suggested',
          importance: 'required',
          importanceBasis: 'cue',
          flags: [],
          evidence: [ev('التسويات البنكية', { cue: 'required' })],
        },
        {
          skill: 'acc.erp',
          mode: 'explicit',
          confidence: 0.8,
          status: 'suggested',
          importance: 'preferred',
          importanceBasis: 'section',
          flags: [],
          evidence: [ev('ERP', { kind: 'acronym', section: 'preferred' })],
        },
        {
          skill: 'acc.vat',
          mode: 'explicit',
          confidence: 0.2,
          status: 'needs_review',
          importance: null,
          importanceBasis: 'none',
          flags: ['negated', 'low_confidence'],
          evidence: [
            ev('ضريبة القيمة المضافة', { kind: 'alias', cue: 'not_required', flags: ['negated'] }),
          ],
        },
      ],
      occupations: [
        {
          occupation: 'acc.ap_clerk',
          family: 'acc',
          score: 0.817,
          category: 'high',
          reasons: [
            { code: 'title_names_occupation', term: 'محاسب حسابات دائنة', kind: 'label' },
            { code: 'core_skills_found', skills: ['acc.ap', 'acc.recon', 'acc.erp'], total: 3 },
          ],
        },
        {
          occupation: 'acc.accountant',
          family: 'acc',
          score: 0.24,
          category: 'low',
          reasons: [
            { code: 'core_skills_found', skills: ['acc.recon', 'acc.erp'], total: 5 },
            { code: 'core_skills_missing', skills: ['acc.gl', 'acc.fs', 'acc.vat'] },
          ],
        },
      ],
      ...over,
    });
    async function result(job: string, status: 'succeeded' | 'failed' = 'succeeded') {
      await jobs.markDispatched(job);
      const res = await signed('POST', `/api/v1/internal/ai-jobs/${job}/result`, {
        jobId: job,
        type: 'extract_vacancy',
        status,
        versions: { vacancyExtractor: 'vacancy-lexical-v1', lexicon: 'lexicon-dev-sample-v0.2' },
        ...(status === 'succeeded'
          ? { result: { outcome: 'extracted', extraction: { skills: 4 } } }
          : { errorCode: 'MASKING_FAILED' }),
      });
      expect(res.status).toBe(200);
      await handlers['ai_job.completed']!(
        message('ai_job.completed', { jobId: job, type: 'extract_vacancy' }),
      );
    }
    async function extracted(): Promise<{ id: string; job: string }> {
      const id = await vacancy();
      const req = await requestExtraction(id);
      expect(req.status).toBe(202);
      const job = req.body.jobId as string;
      await jobs.markDispatched(job);
      const inp = await input(job);
      expect(inp.status).toBe(200);
      const stored = await put(job, suggestions(inp.body.version as number));
      expect(stored.status).toBe(200);
      await result(job);
      return { id, job };
    }
    const view = async (id: string) =>
      http()
        .get(`/api/v1/vacancies/${id}/extraction`)
        .set('Authorization', await delegateA());
    const setSkills = async (id: string, skills: unknown[]) =>
      http()
        .put(`/api/v1/vacancies/${id}/skills`)
        .set('Authorization', await delegateA())
        .send({ skills });

    it('releases the text to the AI service for the current job only, and only signed', async () => {
      const id = await vacancy();
      const req = await requestExtraction(id);
      expect(req.status).toBe(202);
      expect(req.body).toMatchObject({ status: 'requested', repeated: false });
      // The same text asked again is the same request (no second job).
      const again = await requestExtraction(id);
      expect(again.body).toMatchObject({ jobId: req.body.jobId, repeated: true });
      const job = req.body.jobId as string;
      await jobs.markDispatched(job);
      const unsigned = await http().get(`/api/v1/internal/ai-jobs/${job}/vacancy-input`);
      expect(unsigned.status).toBe(401);
      const res = await input(job);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        vacancyId: id,
        title: TITLE,
        description: DESCRIPTION,
        version: expect.any(Number),
      });
      const requested = (await audits(id)).find((e) => e.action === 'vacancy.extraction_requested');
      expect(requested?.actor_role).toBe('employer_delegate');
      expect(requested?.payload).toMatchObject({ jobId: job, superseded: false });
    });

    it('stores suggestions as suggestions: nothing becomes a skill or the occupation on its own', async () => {
      const { id, job } = await extracted();
      const res = await view(id);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'completed', outdated: false, errorCode: null });
      const s = res.body.suggestions;
      expect(s.extractor).toBe('vacancy-lexical-v1');
      const bySkill = Object.fromEntries(
        (s.skills as Record<string, unknown>[]).map((x) => [x.skill, x]),
      );
      expect(bySkill['acc.ap']).toMatchObject({ importance: 'required', saved: null });
      expect(bySkill['acc.erp']).toMatchObject({ importance: 'preferred' });
      expect(bySkill['acc.vat']).toMatchObject({
        importance: null,
        flags: ['negated', 'low_confidence'],
      });
      expect(s.occupations[0]).toMatchObject({
        occupation: 'acc.ap_clerk',
        category: 'high',
        nameAr: 'محاسب حسابات دائنة',
      });
      const file = await http()
        .get(`/api/v1/vacancies/${id}`)
        .set('Authorization', await delegateA());
      expect(file.body.skills).toEqual([]);
      expect(file.body.classification.occupation).toBeNull();
      expect(file.body.classification.suggestedOccupation).toMatchObject({ code: 'acc.ap_clerk' });
      expect(file.body.readiness.gaps).toEqual(
        expect.arrayContaining(['occupation_missing', 'required_skill_missing']),
      );
      const trail = await audits(id);
      const stored = trail.find((e) => e.action === 'vacancy.suggestions_stored');
      expect(stored?.payload).toMatchObject({
        jobId: job,
        taxonomyMismatch: false,
        counts: { skills: 4, required: 2, preferred: 1, importanceUnstated: 1, occupations: 2 },
        suggestedOccupation: 'acc.ap_clerk',
      });
      expect(trail.map((e) => e.action)).toContain('vacancy.extraction_completed');
      // Audit carries codes, counts and versions only: never the vacancy text or contexts.
      expect(JSON.stringify(trail)).not.toContain('التسويات البنكية');
    });

    it('keeps provenance: only current suggestions can be saved as extracted, with their own evidence', async () => {
      const { id } = await extracted();
      const ok = await setSkills(id, [
        { code: 'acc.ap', importance: 'required', source: 'extracted', evidence: 'client text' },
        { code: 'acc.erp', importance: 'preferred', source: 'extracted' },
        { code: 'acc.gl', importance: 'required', source: 'added', evidence: 'employer note' },
      ]);
      expect(ok.status).toBe(200);
      const rows = await db.owner<
        { skill_code: string; source: string; evidence: string | null }[]
      >`
      SELECT skill_code, source, evidence FROM core.vacancy_skills WHERE vacancy_id = ${id}
      ORDER BY skill_code`;
      expect(rows).toEqual([
        { skill_code: 'acc.ap', source: 'extracted', evidence: '…الحسابات الدائنة…' },
        { skill_code: 'acc.erp', source: 'extracted', evidence: '…ERP…' },
        { skill_code: 'acc.gl', source: 'added', evidence: 'employer note' },
      ]);
      // A skill that was not suggested, or that the text says is not required, cannot be "extracted".
      for (const code of ['hr.payroll', 'acc.vat']) {
        const bad = await setSkills(id, [{ code, importance: 'required', source: 'extracted' }]);
        expect(bad.status).toBe(400);
        expect(bad.body.title ?? bad.body.detail).toMatch(/current extraction suggestions/);
      }
      const listed = await view(id);
      const ap = (listed.body.suggestions.skills as { skill: string; saved: unknown }[]).find(
        (x) => x.skill === 'acc.ap',
      );
      expect(ap?.saved).toEqual({ importance: 'required', source: 'extracted' });
    });

    it('a change of title or description refuses late suggestions and marks stored ones outdated', async () => {
      const id = await vacancy();
      const req = await requestExtraction(id);
      const job = req.body.jobId as string;
      await jobs.markDispatched(job);
      const before = await input(job);
      await http()
        .patch(`/api/v1/vacancies/${id}`)
        .set('Authorization', await delegateA())
        .send({ description: `${DESCRIPTION}\nتحديث` });
      expect((await input(job)).status).toBe(409);
      const late = await put(job, suggestions(before.body.version as number));
      expect(late.status).toBe(409);
      expect(late.body.code).toBe('EXTRACTION_NOT_ALLOWED');

      const done = await extracted();
      await http()
        .patch(`/api/v1/vacancies/${done.id}`)
        .set('Authorization', await delegateA())
        .send({ title: 'عنوان آخر' });
      const res = await view(done.id);
      expect(res.body).toMatchObject({ status: 'completed', outdated: true });
      const save = await setSkills(done.id, [
        { code: 'acc.ap', importance: 'required', source: 'extracted' },
      ]);
      expect(save.status).toBe(400);
    });

    it('a new request supersedes the open one; the old job can no longer read or write', async () => {
      const id = await vacancy();
      const first = (await requestExtraction(id)).body.jobId as string;
      await http()
        .patch(`/api/v1/vacancies/${id}`)
        .set('Authorization', await delegateA())
        .send({ description: `${DESCRIPTION}\nسطر جديد` });
      const second = await requestExtraction(id);
      expect(second.body.jobId).not.toBe(first);
      const [old] = await db.owner<{ status: string; error_code: string }[]>`
      SELECT status, error_code FROM core.ai_jobs WHERE id = ${first}`;
      expect(old).toEqual({ status: 'cancelled', error_code: 'SUPERSEDED' });
      expect((await input(first)).status).toBe(409);
      const trail = await audits(id);
      expect(
        trail.filter((e) => e.action === 'vacancy.extraction_requested').at(-1)?.payload,
      ).toMatchObject({
        superseded: true,
      });
    });

    it('validates what the AI service sends and fails closed on a taxonomy mismatch', async () => {
      const id = await vacancy();
      const job = (await requestExtraction(id)).body.jobId as string;
      await jobs.markDispatched(job);
      const version = (await input(job)).body.version as number;
      const outside = suggestions(version);
      (outside.skills as { evidence: { end: number }[] }[])[0]!.evidence[0]!.end = 10_000;
      expect((await put(job, outside)).status).toBe(400);
      const unknownFlag = suggestions(version);
      (unknownFlag.skills as { flags: string[] }[])[0]!.flags = ['hired'];
      expect((await put(job, unknownFlag)).status).toBe(400);
      const guessed = suggestions(version);
      (guessed.skills as { importance: unknown; importanceBasis: string }[])[0]!.importance = null;
      expect((await put(job, guessed)).status).toBe(400);
      expect((await put(job, suggestions(version + 1))).status).toBe(409);

      const mismatch = await put(job, suggestions(version, { taxonomyVersion: 'another-version' }));
      expect(mismatch.status).toBe(200);
      await result(job);
      const res = await view(id);
      expect(res.body.suggestions).toMatchObject({
        skills: [],
        occupations: [],
        limitations: expect.arrayContaining(['no_occupation_signal']),
      });
      const stored = (await audits(id)).find((e) => e.action === 'vacancy.suggestions_stored');
      expect(stored?.payload).toMatchObject({ taxonomyMismatch: true, unknownSkills: 4 });
    });

    it('drops codes that are not in the published reference data', async () => {
      const id = await vacancy();
      const job = (await requestExtraction(id)).body.jobId as string;
      await jobs.markDispatched(job);
      const version = (await input(job)).body.version as number;
      const body = suggestions(version);
      (body.skills as unknown[]).push({
        skill: 'zz.unknown',
        mode: 'explicit',
        confidence: 0.9,
        status: 'suggested',
        importance: 'required',
        importanceBasis: 'section',
        flags: [],
        evidence: [ev('المتطلبات')],
      });
      expect((await put(job, body)).status).toBe(200);
      await result(job);
      const skills = (await view(id)).body.suggestions.skills as { skill: string }[];
      expect(skills.map((x) => x.skill)).not.toContain('zz.unknown');
      const stored = (await audits(id)).find((e) => e.action === 'vacancy.suggestions_stored');
      expect(stored?.payload).toMatchObject({ unknownSkills: 1 });
    });

    it('records a failed job with its code and no suggestions', async () => {
      const id = await vacancy();
      const job = (await requestExtraction(id)).body.jobId as string;
      await result(job, 'failed');
      const res = await view(id);
      expect(res.body).toMatchObject({
        status: 'failed',
        errorCode: 'MASKING_FAILED',
        suggestions: null,
      });
      expect((await audits(id)).map((e) => e.action)).toContain('vacancy.extraction_failed');
    });

    it('another establishment sees nothing and asks for nothing (404); an empty description is refused', async () => {
      const { id } = await extracted();
      const b = await delegateB();
      expect(
        (await http().get(`/api/v1/vacancies/${id}/extraction`).set('Authorization', b)).status,
      ).toBe(404);
      expect((await requestExtraction(id, b)).status).toBe(404);
      const empty = await vacancy('');
      expect((await requestExtraction(empty)).status).toBe(400);
    });
  },
);
