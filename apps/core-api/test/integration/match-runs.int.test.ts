import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OutboxMessage } from '../../src/common/outbox/outbox';
import { signRequest } from '../../src/common/security/service-signature';
import { withContext } from '../../src/db/tenant';
import { COMPONENTS } from '../../src/modules/match-runs';
import { AiJobsService, EMBEDDING_DIMENSIONS } from '../../src/modules/matching';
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
const HR_A = randomUUID();
const S = { acc: randomUUID(), acc2: randomUUID(), hr: randomUUID(), noConsent: randomUUID() };
const DESCRIPTION =
  'نبحث عن محاسب لإعداد القيود اليومية والتسويات البنكية الشهرية وإعداد القوائم المالية والإقرارات الضريبية، مع خبرة في أنظمة تخطيط الموارد.';

/** Synthetic unit vectors: the vacancy points along e0; seekers lean towards it by `cos`. */
const vector = (cos: number, axis: number) => {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  v[0] = cos;
  if (axis !== 0) v[axis] = Math.sqrt(1 - cos * cos);
  return v;
};

describe.skipIf(!hasDb)('match runs (T-05-08, C4.1, BR-01, BR-02, BR-05, BR-07, AI-07)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let jobs: AiJobsService;
  let handlers: ReturnType<typeof workerHandlers>;
  let vacancyId: string;
  let runJob: string;
  let released: Record<string, unknown> & { candidates: Record<string, unknown>[] };
  const versions: Record<string, number> = {};

  const http = () => request(app.getHttpServer());
  const bearer = async (sub: string, roles = ['seeker'], est?: string) =>
    `Bearer ${await kit.sign(claims(sub, roles, est))}`;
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
  const vectorBody = (inputHash: string, v: number[]) => ({
    inputHash,
    model: 'BAAI/bge-m3',
    modelVersion: '5617a9f61b028005a4858fdac845db406aefb181',
    provider: 'local-onnx',
    inputFormat: 'embedding-input-v1',
    maskingVersion: 'rules-v2',
    dimensions: EMBEDDING_DIMENSIONS,
    vector: v,
  });
  const latestJob = async (subject: string, type: string) => {
    const [j] = await db.owner<{ id: string }[]>`SELECT id FROM core.ai_jobs
      WHERE subject_id = ${subject} AND type = ${type} AND status IN ('queued', 'dispatched')
      ORDER BY created_at DESC LIMIT 1`;
    return j!.id;
  };
  async function embed(route: 'profile' | 'vacancy', subject: string, v: number[]) {
    const id = await latestJob(subject, route === 'profile' ? 'embed_profile' : 'embed_vacancy');
    await jobs.markDispatched(id);
    const inp = await signed('GET', `${job(id)}/${route}-embedding-input`);
    expect(inp.status).toBe(200);
    const put = await signed(
      'PUT',
      `${job(id)}/${route}-embedding`,
      vectorBody(inp.body.inputHash, v),
    );
    expect(put.status).toBe(200);
  }
  async function seeker(user: string, skills: string[], consent: boolean, experience?: string) {
    const s = await bearer(user);
    await http().patch('/api/v1/me/profile').set('Authorization', s).send({ city: 'جدة' });
    if (experience)
      await http()
        .post('/api/v1/me/profile/experiences')
        .set('Authorization', s)
        .send({ title: 'محاسب', start: experience, current: true });
    await http().put('/api/v1/me/skills').set('Authorization', s).send({ skills });
    await http().post('/api/v1/me/skills/confirm').set('Authorization', s);
    if (consent)
      await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'matching', version: versions.matching, granted: true }] });
    await handlers['candidate.skills_changed']!(
      message('candidate.skills_changed', { userId: user }),
    );
  }

  beforeAll(async () => {
    process.env.AI_SERVICE_SECRET = VECTOR_KEY;
    db = await openTestDb();
    kit = await tokenKit();
    const published =
      await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE status = 'published'`;
    if (published.length === 0) {
      const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
      d.version.code = `mr-test-${randomUUID().slice(0, 8)}`;
      await new ReferenceImporter().import(db.owner, d, { publish: true });
    }
    for (const r of await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`)
      versions[r.purpose_code] = r.version;
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, A);
    app = await buildApp(kit.verifier, db.app);
    jobs = app.get(AiJobsService);
    handlers = workerHandlers(app);

    await seeker(S.acc, ['acc.gl', 'acc.recon', 'acc.erp'], true, '2019-01');
    await seeker(S.acc2, ['acc.gl'], true);
    await seeker(S.hr, ['hr.payroll', 'hr.labor'], true, '2024-01');
    await seeker(S.noConsent, ['acc.gl', 'acc.recon'], false);
    await embed('profile', S.acc, vector(0.9, 1));
    await embed('profile', S.acc2, vector(0.8, 2));
    await embed('profile', S.hr, vector(0.3, 3));
    // No consent: no embedding job was ever created for this person.
    expect(
      await db.owner`SELECT 1 FROM core.ai_jobs WHERE subject_id = ${S.noConsent}`,
    ).toHaveLength(0);

    const h = await bearer(HR_A, ['employer_hr'], A);
    const created = await http()
      .post('/api/v1/vacancies')
      .set('Authorization', h)
      .set('Idempotency-Key', randomUUID())
      .send({
        title: 'محاسب عام',
        description: DESCRIPTION,
        city: 'الرياض',
        contractType: 'full_time',
        experienceMin: 3,
        qualificationLevel: 'bachelor',
        languages: [{ code: 'ar', level: 'fluent' }],
      });
    expect(created.status).toBe(201);
    vacancyId = created.body.id as string;
    const v = (x = '') => `/api/v1/vacancies/${vacancyId}${x}`;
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
          { code: 'acc.recon', importance: 'required', source: 'added' },
          { code: 'acc.erp', importance: 'preferred', source: 'added' },
        ],
      });
    expect((await http().post(v('/confirm')).set('Authorization', h)).status).toBe(200);
    expect((await http().post(v('/publish')).set('Authorization', h)).status).toBe(200);
    await handlers['vacancy.ready_for_matching']!(
      message('vacancy.ready_for_matching', { vacancyId }),
    );
    await embed('vacancy', vacancyId, vector(1, 0));
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    delete process.env.AI_SERVICE_SECRET;
  });

  it('a stored vacancy vector announces itself and starts one run with the active configuration', async () => {
    const [evt] = await db.owner<{ payload: Record<string, unknown> }[]>`
      SELECT payload FROM outbox.messages WHERE topic = 'vacancy.embedding_stored'
        AND payload->>'vacancyId' = ${vacancyId}`;
    expect(evt).toBeDefined();
    await handlers['vacancy.embedding_stored']!(message('vacancy.embedding_stored', evt!.payload));
    const [run] = await db.owner<
      { status: string; scoring_config_version: string; job_id: string }[]
    >`
      SELECT status, scoring_config_version, job_id FROM core.match_runs WHERE vacancy_id = ${vacancyId}`;
    expect(run).toMatchObject({
      status: 'requested',
      scoring_config_version: 'scoring-v0-provisional',
    });
    runJob = run!.job_id;
  });

  it('releases consented, confirmed seekers only, pseudonymous, with allow-listed features (BR-05, AI-07)', async () => {
    await jobs.markDispatched(runJob);
    const res = await signed('GET', `${job(runJob)}/match-input`);
    expect(res.status).toBe(200);
    released = res.body;
    expect(released.inputFormat).toBe('match-input-v1');
    expect(released.vacancy).toEqual({
      required: ['acc.gl', 'acc.recon'],
      preferred: ['acc.erp'],
      experienceMin: 3,
      experienceMax: null,
      qualificationRank: 3,
      languages: [{ code: 'ar', rank: 2 }],
    });
    expect(released.candidates).toHaveLength(3);
    const text = JSON.stringify(released);
    for (const id of Object.values(S)) expect(text).not.toContain(id);
    expect(text).not.toContain('محاسب عام');
    expect(text).not.toContain('جدة');
    for (const c of released.candidates)
      expect(Object.keys(c).sort()).toEqual([
        'experienceYears',
        'filters',
        'languages',
        'qualificationRank',
        'ref',
        'similarity',
        'skills',
      ]);
    // Reference names only, for the reasons (T-05-09).
    const labels = released.labels as {
      skills: Record<string, { ar: string; en?: string }>;
      languages: Record<string, { ar: string; en: string }>;
    };
    expect(labels.skills['acc.gl']!.ar).toBe('المحاسبة العامة');
    expect(Object.keys(labels.skills)).toEqual(
      expect.arrayContaining(['acc.gl', 'acc.recon', 'acc.erp']),
    );
    expect(labels.languages).toEqual({ ar: { ar: 'العربية', en: 'Arabic' } });
    // Ordered by similarity from the HNSW recall.
    const sims = released.candidates.map((c) => c.similarity as number);
    expect(sims).toEqual([...sims].sort((a, b) => b - a));
    expect(sims[0]).toBeCloseTo(0.9, 5);
  });

  it('evaluates every eligibility check for everyone and logs it; flag mode excludes nobody (BR-07)', async () => {
    const [run] = await db.owner<
      { filter_log: Record<string, unknown>; pool_size: number; recalled: number }[]
    >`
      SELECT filter_log, pool_size, recalled FROM core.match_runs WHERE job_id = ${runJob}`;
    expect(run!.pool_size).toBe(3);
    expect(run!.recalled).toBe(3);
    expect(run!.filter_log).toEqual({
      location: { mode: 'flag', failed: 3 },
      experience: { mode: 'flag', failed: 2 },
      qualification: { mode: 'flag', failed: 3 },
      excluded: 0,
      stale: 0,
    });
    const acc = released.candidates[0]!;
    expect(acc.filters).toEqual({ location: false, experience: true, qualification: false });
    expect(acc.experienceYears as number).toBeGreaterThan(3);
  });

  it('re-releasing gives the same input (determinism of the release)', async () => {
    const again = await signed('GET', `${job(runJob)}/match-input`);
    expect(again.body).toEqual(released);
    const hashes = await db.owner<{ release_hash: string }[]>`
      SELECT release_hash FROM core.match_runs WHERE job_id = ${runJob}`;
    expect(hashes[0]!.release_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  const REQUIRED = ['acc.gl', 'acc.recon'];
  const text = { ar: 'نص', en: 'text' };
  const reasonsFor = (skills: string[]) => {
    const held = REQUIRED.filter((s) => skills.includes(s));
    const gaps = REQUIRED.filter((s) => !skills.includes(s));
    return [
      {
        code: 'REQUIRED_MATCHED',
        params: held.length
          ? { matched: held.length, total: 2, skills: held, more: 0 }
          : { matched: 0, total: 2 },
        text,
        phrasing: 'template',
      },
      gaps.length
        ? { code: 'REQUIRED_GAPS', params: { skills: gaps, more: 0 }, text, phrasing: 'template' }
        : { code: 'REQUIRED_NO_GAPS', params: {}, text, phrasing: 'template' },
      { code: 'SIMILARITY', params: { band: 'high' }, text, phrasing: 'template' },
    ];
  };
  const results = (over: Record<string, unknown> = {}) => ({
    scorer: 'composite-v1',
    configVersion: 'scoring-v0-provisional',
    inputHash: 'f'.repeat(64),
    explanations: 'reasons-v1',
    results: released.candidates.map((c, i) => ({
      reasons: reasonsFor(c.skills as string[]),
      ref: c.ref,
      rank: i + 1,
      composite: Math.round((0.9 - i * 0.2) * 1e6) / 1e6,
      components: Object.fromEntries(COMPONENTS.map((k) => [k, 0.5])),
      evidence: { requiredMatched: [] },
      filters: c.filters,
      belowThreshold: i === 2,
    })),
    ...over,
  });

  it('refuses incomplete, reordered or foreign results', async () => {
    const put = (b: unknown) => signed('PUT', `${job(runJob)}/match-results`, b);
    const r = results();
    expect((await put({ ...r, results: r.results.slice(1) })).status).toBe(400);
    expect((await put({ ...r, configVersion: 'other' })).status).toBe(400);
    const swapped = results();
    swapped.results[0]!.rank = 2;
    swapped.results[1]!.rank = 1;
    expect((await put(swapped)).status).toBe(400);
    const foreign = results();
    foreign.results[0]!.ref = 'not-released';
    expect((await put(foreign)).status).toBe(400);
  });

  it('refuses reasons that cite a skill absent from the released profile, or fewer than three (AI-05, T-05-09)', async () => {
    const put = (b: unknown) => signed('PUT', `${job(runJob)}/match-results`, b);
    const ungrounded = results();
    const first = ungrounded.results[0]!;
    const notHeld = ['it.python'];
    first.reasons[0] = {
      code: 'REQUIRED_MATCHED',
      params: { matched: 1, total: 2, skills: notHeld, more: 0 },
      text,
      phrasing: 'template',
    };
    const res = await put(ungrounded);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('it.python');
    const heldAsGap = results();
    const held = (released.candidates[0]!.skills as string[]).filter((s) => REQUIRED.includes(s));
    expect(held.length).toBeGreaterThan(0);
    heldAsGap.results[0]!.reasons[1] = {
      code: 'REQUIRED_GAPS',
      params: { skills: held, more: 0 },
      text,
      phrasing: 'template',
    };
    expect((await put(heldAsGap)).status).toBe(400);
    const short = results();
    short.results[0]!.reasons = short.results[0]!.reasons.slice(0, 2);
    expect((await put(short)).status).toBe(400);
    expect((await put({ ...results(), explanations: undefined })).status).toBe(400);
    const oneLanguage = results();
    oneLanguage.results[0]!.reasons[2] = {
      code: 'SIMILARITY',
      params: { band: 'high' },
      text: { ar: 'نص' } as typeof text,
      phrasing: 'template',
    };
    expect((await put(oneLanguage)).status).toBe(400);
  });

  it('stores ranks and components; a seeker who withdrew since the release is marked, not scored', async () => {
    await http()
      .post('/api/v1/me/consents/matching/withdraw')
      .set('Authorization', await bearer(S.acc2));
    const res = await signed('PUT', `${job(runJob)}/match-results`, results());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ stored: 2, consentWithdrawn: 1 });
    const rows = await db.owner<{ user_id: string; status: string; rank_system: number | null }[]>`
      SELECT r.user_id, r.status, r.rank_system FROM core.match_results r
      JOIN core.match_runs m ON m.id = r.run_id WHERE m.job_id = ${runJob} ORDER BY rank_system NULLS LAST`;
    expect(rows.map((r) => [r.user_id, r.status])).toEqual([
      [S.acc, 'scored'],
      [S.hr, 'scored'],
      [S.acc2, 'consent_withdrawn'],
    ]);
    const [a] = await db.owner<{ model_version: string; payload: Record<string, unknown> }[]>`
      SELECT model_version, payload FROM audit.events WHERE action = 'match_run.scored'
        AND entity_id = ${vacancyId}`;
    expect(a!.model_version).toBe(
      'scorer=composite-v1;config=scoring-v0-provisional;explanations=reasons-v1',
    );
    const stored = await db.owner<{ n: number; version: string }[]>`
      SELECT jsonb_array_length(r.reasons)::int AS n, m.explanation_version AS version
      FROM core.match_results r JOIN core.match_runs m ON m.id = r.run_id
      WHERE m.job_id = ${runJob} AND r.status = 'scored'`;
    expect(stored).toHaveLength(2);
    for (const x of stored) expect(x).toEqual({ n: 3, version: 'reasons-v1' });
    expect(a!.payload).toMatchObject({ scored: 2, consentWithdrawn: 1, belowThreshold: 1 });
    // A second delivery after the run is scored is refused.
    expect((await signed('PUT', `${job(runJob)}/match-results`, results())).status).toBe(409);
  });

  it('no application, status or employer view is created by a run (BR-01, BR-02)', async () => {
    const employer = await withContext(
      db.app,
      { userId: HR_A, role: 'employer_hr', establishmentId: A },
      async (tx) => [
        ...(await tx`SELECT 1 FROM core.match_results`),
        ...(await tx`SELECT 1 FROM core.match_runs`),
      ],
    );
    expect(employer).toHaveLength(0);
    const reviewer = await withContext(
      db.app,
      { userId: randomUUID(), role: 'reviewer', establishmentId: null },
      (tx) => tx`SELECT 1 FROM core.match_results`,
    );
    expect(reviewer).toHaveLength(0);
    const tables = await db.owner<
      { n: number }[]
    >`SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_schema = 'core' AND table_name = 'applications'`;
    if (tables[0]!.n > 0)
      expect(
        await db.owner`SELECT 1 FROM core.applications WHERE vacancy_id = ${vacancyId}`,
      ).toHaveLength(0);
  });

  it('an administrator reads the ranked list under pseudonymous refs, audited; others cannot (D-25, BR-01)', async () => {
    const admin = await bearer(randomUUID(), ['platform_admin']);
    const list = await http().get('/api/v1/admin/match-runs').set('Authorization', admin);
    expect(list.status).toBe(200);
    const mine = (list.body.runs as { id: string; vacancyId: string; scored: number }[]).find(
      (r) => r.vacancyId === vacancyId,
    );
    expect(mine).toMatchObject({ scored: 2, provisionalConfig: true });
    const res = await http()
      .get(`/api/v1/admin/match-runs/${mine!.id}`)
      .set('Authorization', admin);
    expect(res.status).toBe(200);
    // System ranks are kept as scored (the seeker who withdrew before storage held rank 2).
    expect(res.body.results.map((r: { rank: number }) => r.rank)).toEqual([1, 3]);
    expect(res.body.notShown).toBe(1);
    for (const r of res.body.results) {
      expect(r.reasons.length).toBeGreaterThanOrEqual(3);
      expect(r.candidateRef).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
    // No user id, name or contact leaves in the ranked list.
    const body = JSON.stringify(res.body);
    for (const id of Object.values(S)) expect(body).not.toContain(id);
    expect(body).not.toMatch(/[\w.]+@[\w-]+\.[a-z]{2,}|user_?id/i);
    const [a] = await db.owner<{ actor_role: string; payload: Record<string, unknown> }[]>`
      SELECT actor_role, payload FROM audit.events WHERE action = 'match_run.viewed'
        AND entity_id = ${vacancyId} ORDER BY chain_seq DESC LIMIT 1`;
    expect(a).toMatchObject({
      actor_role: 'platform_admin',
      payload: { runId: mine!.id, results: 2 },
    });
    for (const [sub, roles, est] of [
      [HR_A, ['employer_hr'], A],
      [randomUUID(), ['reviewer'], undefined],
      [S.acc, ['seeker'], undefined],
    ] as const)
      expect(
        (
          await http()
            .get(`/api/v1/admin/match-runs/${mine!.id}`)
            .set('Authorization', await bearer(sub, [...roles], est))
        ).status,
      ).toBe(403);
    expect(
      (await http().get(`/api/v1/admin/match-runs/${randomUUID()}`).set('Authorization', admin))
        .status,
    ).toBe(404);
  });

  it('the employer sees only that the list awaits review; another establishment gets 404 (BR-01)', async () => {
    const res = await http()
      .get(`/api/v1/vacancies/${vacancyId}/matching`)
      .set('Authorization', await bearer(HR_A, ['employer_hr'], A));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['status', 'updatedAt']);
    expect(res.body.status).toBe('awaiting_review');
    const foreign = await http()
      .get(`/api/v1/vacancies/${vacancyId}/matching`)
      .set('Authorization', await bearer(randomUUID(), ['employer_delegate'], randomUUID()));
    expect(foreign.status).toBe(404);
  });

  it('a changed skill list makes a vector stale: dropped and counted, never scored', async () => {
    const s = await bearer(S.hr);
    await http()
      .put('/api/v1/me/skills')
      .set('Authorization', s)
      .send({ skills: ['hr.payroll'] });
    await http().post('/api/v1/me/skills/confirm').set('Authorization', s);
    // The new embedding job is not run, so the stored vector still reflects the old list.
    const runId = await app
      .get((await import('../../src/modules/match-runs')).MatchRunService)
      .request(vacancyId);
    expect(runId).not.toBeNull();
    const [r] = await db.owner<
      { job_id: string }[]
    >`SELECT job_id FROM core.match_runs WHERE id = ${runId}`;
    await jobs.markDispatched(r!.job_id);
    const res = await signed('GET', `${job(r!.job_id)}/match-input`);
    expect(res.status).toBe(200);
    expect(res.body.candidates).toHaveLength(1);
    const [run] = await db.owner<{ filter_log: { stale: number } }[]>`
      SELECT filter_log FROM core.match_runs WHERE id = ${runId}`;
    expect(run!.filter_log.stale).toBe(1);
  });

  it('closing the vacancy refuses the open run; the old job is superseded on a new request', async () => {
    const [open] = await db.owner<{ job_id: string }[]>`SELECT job_id FROM core.match_runs
      WHERE vacancy_id = ${vacancyId} AND status = 'released'`;
    await http()
      .post(`/api/v1/vacancies/${vacancyId}/close`)
      .set('Authorization', await bearer(HR_A, ['employer_hr'], A))
      .send({ reason: 'شُغلت الوظيفة' });
    expect((await signed('GET', `${job(open!.job_id)}/match-input`)).status).toBe(409);
    expect((await signed('GET', `${job(randomUUID())}/match-input`)).status).toBe(404);
  });

  it('a seeker who withdraws after scoring disappears from the ranked list (BR-05)', async () => {
    const admin = await bearer(randomUUID(), ['platform_admin']);
    const [run] = await db.owner<{ id: string }[]>`SELECT id FROM core.match_runs
      WHERE job_id = ${runJob}`;
    await http()
      .post('/api/v1/me/consents/matching/withdraw')
      .set('Authorization', await bearer(S.hr));
    const res = await http().get(`/api/v1/admin/match-runs/${run!.id}`).set('Authorization', admin);
    expect(res.body.results).toHaveLength(1);
    expect(res.body.notShown).toBe(2);
  });
});
