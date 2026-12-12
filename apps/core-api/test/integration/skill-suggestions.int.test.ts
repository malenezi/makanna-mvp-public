import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const PDF = 'application/pdf';
const STORE = mkdtempSync(join(tmpdir(), 'mk-suggestions-'));
const fakePdf = Buffer.from('%PDF-1.7\n% synthetic CV for suggestion tests\n%%EOF\n');
const TEXT = 'Skills: payroll, balance sheet, no experience in procurement';

describe.skipIf(!hasDb)('skill suggestions from a CV (T-05-05, C2.4, C2.5, BR-05, BR-08)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let jobs: AiJobsService;
  let handlers: ReturnType<typeof workerHandlers>;
  let taxonomy: string;
  const versions: Record<string, number> = {};

  beforeAll(async () => {
    process.env.AI_SERVICE_SECRET = VECTOR_KEY;
    process.env.DEV_STORAGE_DIR = STORE;
    db = await openTestDb();
    kit = await tokenKit();
    const published = await db.owner<{ code: string }[]>`
      SELECT code FROM ref.taxonomy_versions WHERE status = 'published'`;
    if (published.length === 0) {
      const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
      d.version.code = `sugg-test-${randomUUID().slice(0, 8)}`;
      await new ReferenceImporter().import(db.owner, d, { publish: true });
      taxonomy = d.version.code;
    } else taxonomy = published[0]!.code;
    for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
      versions[r.purpose_code] = r.version;
    app = await buildApp(kit.verifier, db.app);
    jobs = app.get(AiJobsService);
    handlers = workerHandlers(app);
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
  const derived = (id: string) => join(STORE, 'derived', 'cv', id, 'skill-suggestions');
  const audits = async (id: string) =>
    db.owner<{ action: string; actor_role: string; payload: Record<string, unknown> }[]>`
      SELECT action, actor_role, payload FROM audit.events WHERE entity_id = ${id} ORDER BY chain_seq`;

  async function seeker(): Promise<string> {
    const user = randomUUID();
    await http()
      .post('/api/v1/me/consents')
      .set('Authorization', await bearer(user))
      .send({
        decisions: [{ purpose: 'cv_processing', version: versions.cv_processing, granted: true }],
      });
    return user;
  }

  async function upload(user: string): Promise<{ id: string; job: string }> {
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
    await http().post(`/api/v1/me/cv/${id}/complete`).set('Authorization', auth);
    await handlers['cv.uploaded']!(message('cv.uploaded', { documentId: id, userId: user }));
    const [d] = await db.owner<{ processing_job_id: string }[]>`
      SELECT processing_job_id FROM core.cv_documents WHERE id = ${id}`;
    return { id, job: d!.processing_job_id };
  }

  const evidence = (term: string, kind: string, over: Record<string, unknown> = {}) => {
    const start = TEXT.toLowerCase().indexOf(term.toLowerCase());
    return {
      mode: kind === 'indicator' ? 'inferred' : 'explicit',
      kind,
      term,
      start,
      end: start + term.length,
      originalStart: start,
      originalEnd: start + term.length,
      source: 'page:1',
      section: 'skills',
      context: TEXT,
      flags: [],
      ...over,
    };
  };
  const suggestions = (tax = taxonomy, extra: unknown[] = []) => ({
    extractor: 'lexical-v1',
    lexicon: 'lexicon-dev-sample-v0.1',
    taxonomyVersion: tax,
    thresholds: { reviewBelow: 0.75, suggestMin: 0.5 },
    limitations: ['lexical_matching_only', 'sample_taxonomy', 'inferred_skills_need_review'],
    skills: [
      {
        skill: 'hr.payroll',
        mode: 'explicit',
        confidence: 0.93,
        status: 'suggested',
        flags: [],
        evidence: [evidence('payroll', 'label')],
      },
      {
        skill: 'acc.fs',
        mode: 'inferred',
        confidence: 0.6,
        status: 'needs_review',
        flags: ['inferred'],
        evidence: [evidence('balance sheet', 'indicator')],
      },
      {
        skill: 'log.procurement',
        mode: 'explicit',
        confidence: 0.2,
        status: 'needs_review',
        flags: ['negated', 'low_confidence'],
        evidence: [evidence('procurement', 'label', { flags: ['negated'] })],
      },
      ...extra,
    ],
  });
  const artifacts = (skills: unknown) => ({
    text: TEXT,
    offsets: [...TEXT].map((_, i) => i),
    masked: TEXT,
    maskingVersion: 'rules-v2',
    maskedEntities: {},
    skills,
  });
  const putArtifacts = (job: string, body: unknown) => {
    const path = `/api/v1/internal/ai-jobs/${job}/cv-artifacts`;
    const raw = JSON.stringify(body);
    return http()
      .put(path)
      .set('Content-Type', 'application/json')
      .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'PUT', path, raw))
      .send(raw);
  };
  async function finish(job: string) {
    await jobs.markDispatched(job);
    const path = `/api/v1/internal/ai-jobs/${job}/result`;
    const raw = JSON.stringify({
      jobId: job,
      type: 'process_cv',
      status: 'succeeded',
      versions: { ingestion: 'a01-v1', scanner: 'eicar-only-dev', skillExtractor: 'lexical-v1' },
      result: {
        scan: 'clean',
        outcome: 'extracted',
        quality: { pages: 1, chars: TEXT.length, languages: ['en'] },
        provenance: { scanner: 'eicar-only-dev', scanTrust: 'development-only', format: 'pdf' },
        masking: { version: 'rules-v2', entities: {} },
        extraction: { extractor: 'lexical-v1', skills: 3, suggested: 1, needsReview: 2 },
      },
    });
    const res = await http()
      .post(path)
      .set('Content-Type', 'application/json')
      .set('X-Makanna-Signature', signRequest(VECTOR_KEY, 'POST', path, raw))
      .send(raw);
    expect(res.status).toBe(200);
    await handlers['ai_job.completed']!(
      message('ai_job.completed', { jobId: job, type: 'process_cv' }),
    );
  }
  async function parsedCv(user: string, skills: unknown = suggestions()) {
    const d = await upload(user);
    const put = await putArtifacts(d.job, artifacts(skills));
    expect(put.status).toBe(200);
    await finish(d.job);
    return d;
  }
  const list = async (user: string) =>
    http()
      .get('/api/v1/me/cv/skill-suggestions')
      .set('Authorization', await bearer(user));
  const decide = async (user: string, skill: string, what: 'accept' | 'dismiss') =>
    http()
      .post(`/api/v1/me/cv/skill-suggestions/${skill}/${what}`)
      .set('Authorization', await bearer(user))
      .set('Idempotency-Key', randomUUID());
  const skills = async (user: string) =>
    db.owner<{ skill_code: string; source: string; source_span: string; confidence: string }[]>`
      SELECT skill_code, source, source_span, confidence FROM core.candidate_skills
      WHERE user_id = ${user} ORDER BY skill_code`;

  it('stores suggestions with the CV and shows them to the seeker as suggestions, never as facts', async () => {
    const user = await seeker();
    const d = await parsedCv(user);
    expect(existsSync(derived(d.id))).toBe(true);
    const res = await list(user);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      documentId: d.id,
      extractor: 'lexical-v1',
      taxonomyVersion: taxonomy,
      limitations: expect.arrayContaining(['lexical_matching_only', 'inferred_skills_need_review']),
    });
    const items = Object.fromEntries(
      (res.body.items as Record<string, unknown>[]).map((i) => [i.skill, i]),
    );
    expect(items['hr.payroll']).toMatchObject({
      mode: 'explicit',
      status: 'suggested',
      decision: 'pending',
      nameEn: 'Payroll',
    });
    expect(items['acc.fs']).toMatchObject({ mode: 'inferred', status: 'needs_review' });
    expect(items['log.procurement']).toMatchObject({ flags: ['negated', 'low_confidence'] });
    expect((items['hr.payroll'] as { evidence: unknown[] }).evidence[0]).toMatchObject({
      start: 8,
      end: 15,
      context: TEXT,
    });
    // Nothing became a skill on its own (BR-02 spirit for seekers: no automatic decisions).
    expect(await skills(user)).toEqual([]);
    const stored = (await audits(d.id)).find((e) => e.action === 'cv.artifacts_stored');
    expect(stored?.payload).toMatchObject({
      skillExtractor: 'lexical-v1',
      suggestionCounts: { skills: 3, suggested: 1, needsReview: 2, inferred: 1 },
      unknownSkills: 0,
      taxonomyMismatch: false,
    });
    const parsed = (await audits(d.id)).find((e) => e.action === 'cv.parsed');
    expect(parsed?.payload.extraction).toMatchObject({ extractor: 'lexical-v1', skills: 3 });
    // Audit entries carry codes, counts and versions only: no CV text.
    expect(JSON.stringify(await audits(d.id))).not.toContain('balance sheet');
  });

  it('accepting adds the skill as extracted with its confidence and context and withdraws the confirmation', async () => {
    const user = await seeker();
    const d = await parsedCv(user);
    await http()
      .put('/api/v1/me/skills')
      .set('Authorization', await bearer(user))
      .send({ skills: ['sales.crm'] });
    await http()
      .post('/api/v1/me/skills/confirm')
      .set('Authorization', await bearer(user))
      .set('Idempotency-Key', randomUUID());
    const res = await decide(user, 'hr.payroll', 'accept');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ skill: 'hr.payroll', decision: 'accepted', repeated: false });
    expect((await decide(user, 'hr.payroll', 'accept')).body.repeated).toBe(true);
    const rows = await skills(user);
    expect(rows.find((r) => r.skill_code === 'hr.payroll')).toMatchObject({
      source: 'extracted',
      source_span: TEXT,
      confidence: '0.930',
    });
    const [p] = await db.owner<{ skills_confirmed_at: Date | null }[]>`
      SELECT skills_confirmed_at FROM core.candidate_profiles WHERE user_id = ${user}`;
    expect(p!.skills_confirmed_at).toBeNull();
    expect((await list(user)).body.items[0]).toMatchObject({ decision: 'accepted' });
    const a = (await audits(d.id)).find((e) => e.action === 'cv.skill_suggestion_accepted');
    expect(a).toMatchObject({
      actor_role: 'seeker',
      payload: {
        skill: 'hr.payroll',
        mode: 'explicit',
        confidence: 0.93,
        evidence: `cv:${d.id}#8-15`,
        extractor: 'lexical-v1',
      },
    });
    // Dismissing it again removes the skill it added.
    expect((await decide(user, 'hr.payroll', 'dismiss')).status).toBe(200);
    expect((await skills(user)).map((r) => r.skill_code)).toEqual(['sales.crm']);
  });

  it('an accepted suggestion never overwrites a skill the seeker added by hand', async () => {
    const user = await seeker();
    await parsedCv(user);
    await http()
      .put('/api/v1/me/skills')
      .set('Authorization', await bearer(user))
      .send({ skills: ['hr.payroll'] });
    expect((await decide(user, 'hr.payroll', 'accept')).status).toBe(200);
    expect(await skills(user)).toEqual([
      expect.objectContaining({ skill_code: 'hr.payroll', source: 'self_added' }),
    ]);
    expect((await decide(user, 'hr.payroll', 'dismiss')).status).toBe(200);
    expect((await skills(user)).map((r) => r.source)).toEqual(['self_added']);
  });

  it('refuses unknown skills, other people and a missing consent', async () => {
    const user = await seeker();
    const other = await seeker();
    await parsedCv(user);
    expect((await decide(user, 'sales.crm', 'accept')).status).toBe(404); // not suggested
    expect((await decide(user, 'BAD CODE', 'accept')).status).toBe(400);
    // Another seeker sees nothing of it and cannot decide on it.
    expect((await list(other)).body).toMatchObject({ documentId: null, items: [] });
    expect((await decide(other, 'hr.payroll', 'accept')).status).toBe(404);
    // Without the cv_processing consent there is no access (BR-05).
    const stranger = randomUUID();
    expect((await list(stranger)).status).toBe(403);
    expect((await decide(stranger, 'hr.payroll', 'accept')).status).toBe(403);
  });

  it('drops suggestions outside the published taxonomy, and all of them for another taxonomy version', async () => {
    const user = await seeker();
    const extra = {
      skill: 'zz.unknown',
      mode: 'explicit',
      confidence: 0.9,
      status: 'suggested',
      flags: [],
      evidence: [evidence('payroll', 'label')],
    };
    const d = await parsedCv(user, suggestions(taxonomy, [extra]));
    expect((await list(user)).body.items.map((i: { skill: string }) => i.skill)).not.toContain(
      'zz.unknown',
    );
    const stored = (await audits(d.id)).find((e) => e.action === 'cv.artifacts_stored');
    expect(stored?.payload).toMatchObject({ unknownSkills: 1 });
    const user2 = await seeker();
    const d2 = await parsedCv(user2, suggestions('another-taxonomy'));
    expect((await list(user2)).body.items).toEqual([]);
    const stored2 = (await audits(d2.id)).find((e) => e.action === 'cv.artifacts_stored');
    expect(stored2?.payload).toMatchObject({ taxonomyMismatch: true, unknownSkills: 3 });
  });

  it('refuses malformed suggestions: spans outside the text, a flagged plain suggestion', async () => {
    const user = await seeker();
    const d = await upload(user);
    const bad = suggestions();
    (bad.skills[0] as { evidence: { end: number }[] }).evidence[0]!.end = 9999;
    expect((await putArtifacts(d.job, artifacts(bad))).status).toBe(400);
    const flagged = suggestions();
    (flagged.skills[1] as { status: string }).status = 'suggested';
    expect((await putArtifacts(d.job, artifacts(flagged))).status).toBe(400);
    expect(existsSync(derived(d.id))).toBe(false);
  });

  it('replacing the CV removes its suggestions; the new CV starts with none', async () => {
    const user = await seeker();
    const first = await parsedCv(user);
    expect(existsSync(derived(first.id))).toBe(true);
    const second = await upload(user);
    await handlers['cv.replaced']?.(message('cv.replaced', { documentId: first.id, userId: user }));
    expect(existsSync(derived(first.id))).toBe(false);
    const res = await list(user);
    expect(res.body.items).toEqual([]);
    expect(second.id).not.toBe(first.id);
  });

  it('withdrawing cv_processing erases the suggestions and the skills accepted from them', async () => {
    const user = await seeker();
    const d = await parsedCv(user);
    expect((await decide(user, 'hr.payroll', 'accept')).status).toBe(200);
    await http()
      .post('/api/v1/me/consents/cv_processing/withdraw')
      .set('Authorization', await bearer(user));
    // Erasure runs on withdrawal (proposed policy pending Gate 1, migration 0014).
    for (let i = 0; i < 20 && existsSync(derived(d.id)); i++)
      await new Promise((r) => setTimeout(r, 50));
    expect(existsSync(derived(d.id))).toBe(false);
    expect((await skills(user)).filter((s) => s.source === 'extracted')).toEqual([]);
    expect((await list(user)).status).toBe(403);
  });

  it('deleting the CV removes its suggestions', async () => {
    const user = await seeker();
    const d = await parsedCv(user);
    const res = await http()
      .delete(`/api/v1/me/cv/${d.id}`)
      .set('Authorization', await bearer(user));
    expect(res.status).toBe(200);
    expect(existsSync(derived(d.id))).toBe(false);
    expect((await list(user)).body).toMatchObject({ documentId: null, items: [] });
  });
});
