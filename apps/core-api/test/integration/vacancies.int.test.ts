import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ReferenceImporter, type TaxonomyDataset } from '../../src/modules/reference-data';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { TENANT_FIXTURES } from './tenant-fixtures';

const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const A = randomUUID();
const B = randomUUID();
const PENDING = randomUUID();
const REJECTED = randomUUID();
const SUSPENDED = randomUUID();
const ADMIN = randomUUID();
const DELEGATE_A = randomUUID();
const HR_A = randomUUID();
const HR_A2 = randomUUID();
const DELEGATE_B = randomUUID();
const DELEGATE_P = randomUUID();

const DESCRIPTION =
  'نبحث عن محاسب لإعداد القيود اليومية والتسويات البنكية الشهرية وإعداد القوائم المالية والإقرارات الضريبية، مع خبرة في أنظمة تخطيط الموارد.';

describe.skipIf(!hasDb)('vacancy file (T-04-10, T-04-11, C3.2–C3.7, BR-06, J-EM-2)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let vacancyId: string;

  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    const published =
      await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE status = 'published'`;
    if (published.length === 0) {
      const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
      d.version.code = `vac-test-${randomUUID().slice(0, 8)}`;
      await new ReferenceImporter().import(db.owner, d, { publish: true });
    }
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, A);
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, B);
    await db.owner`INSERT INTO core.establishments (id, name_ar, status, synthetic)
      VALUES (${PENDING}, 'منشأة بانتظار التفعيل', 'pending', true)`;
    for (const [id, status] of [
      [REJECTED, 'rejected'],
      [SUSPENDED, 'suspended'],
    ] as const)
      await db.owner`INSERT INTO core.establishments (id, name_ar, status, synthetic)
        VALUES (${id}, 'منشأة تركيبية غير مفعّلة', ${status}, true)`;
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const http = () => request(app.getHttpServer());
  const as = async (sub: string, roles: string[], est?: string) =>
    `Bearer ${await kit.sign(claims(sub, roles, est))}`;
  const delegateA = () => as(DELEGATE_A, ['employer_delegate'], A);
  const hrA = () => as(HR_A, ['employer_hr'], A);
  const hrA2 = () => as(HR_A2, ['employer_hr'], A);
  const delegateB = () => as(DELEGATE_B, ['employer_delegate'], B);
  const admin = () => as(ADMIN, ['platform_admin']);
  const v = (suffix = '') => `/api/v1/vacancies/${vacancyId}${suffix}`;

  async function topics() {
    const rows = await db.owner<{ topic: string }[]>`
      SELECT topic FROM outbox.messages WHERE payload->>'vacancyId' = ${vacancyId} ORDER BY created_at, id`;
    // Messages from one transaction share a timestamp, so compare them as a sorted list.
    return rows.map((r) => r.topic).sort();
  }
  async function auditActions() {
    const rows = await db.owner<{ action: string }[]>`
      SELECT action FROM audit.events WHERE entity_type = 'vacancy' AND entity_id = ${vacancyId}
      ORDER BY chain_seq`;
    return rows.map((r) => r.action);
  }

  it('an HR officer creates a draft vacancy assigned to them', async () => {
    const res = await http()
      .post('/api/v1/vacancies')
      .set('Authorization', await hrA())
      .send({
        title: 'محاسب عام',
        description: DESCRIPTION,
        languages: [{ code: 'ar', level: 'native' }],
      });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'draft', title: 'محاسب عام' });
    expect(res.body.readiness.gaps).toEqual(
      expect.arrayContaining([
        'fields_incomplete',
        'occupation_missing',
        'not_confirmed',
        'not_published',
      ]),
    );
    expect(res.body.history).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: 'draft' }),
    ]);
    vacancyId = res.body.id;
  });

  it('has no sector field and refuses unknown fields', async () => {
    const res = await http()
      .patch(v())
      .set('Authorization', await hrA())
      .send({ sector: 'retail' });
    expect(res.status).toBe(400);
  });

  it('scopes HR officers to their vacancies; the delegate and administrator see them', async () => {
    expect(
      (
        await http()
          .get(v())
          .set('Authorization', await hrA2())
      ).status,
    ).toBe(404);
    const list = await http()
      .get('/api/v1/vacancies')
      .set('Authorization', await hrA2());
    expect(list.body.items.map((i: { id: string }) => i.id)).not.toContain(vacancyId);
    expect(
      (
        await http()
          .get(v())
          .set('Authorization', await delegateA())
      ).status,
    ).toBe(200);
    expect(
      (
        await http()
          .get(v())
          .set('Authorization', await admin())
      ).status,
    ).toBe(200);
    expect(
      (
        await http()
          .post('/api/v1/vacancies')
          .set('Authorization', await admin())
          .send({ title: 'س' })
      ).status,
    ).toBe(403);
    expect(
      (
        await http()
          .get('/api/v1/vacancies')
          .set('Authorization', await as(randomUUID(), ['seeker']))
      ).status,
    ).toBe(403);
  });

  it('another establishment sees nothing and changes nothing (404)', async () => {
    const b = await delegateB();
    expect((await http().get(v()).set('Authorization', b)).status).toBe(404);
    expect((await http().patch(v()).set('Authorization', b).send({ city: 'جدة' })).status).toBe(
      404,
    );
    expect((await http().post(v('/publish')).set('Authorization', b)).status).toBe(404);
    const list = await http().get('/api/v1/vacancies').set('Authorization', b);
    expect(list.body.items.map((i: { id: string }) => i.id)).not.toContain(vacancyId);
  });

  it('refuses publication before the fields and the confirmation are complete', async () => {
    let res = await http()
      .post(v('/publish'))
      .set('Authorization', await hrA());
    expect(res.status).toBe(400);
    expect(res.body.title).toMatch(/city.*contractType.*experienceMin/);
    res = await http()
      .patch(v())
      .set('Authorization', await hrA())
      .send({ city: 'الرياض', contractType: 'full_time', experienceMin: 2, experienceMax: 5 });
    expect(res.status).toBe(200);
    expect(res.body.readiness.fieldsMissing).toEqual([]);
    expect(res.body.classification.level).toBe('entry');
    res = await http()
      .post(v('/publish'))
      .set('Authorization', await hrA());
    expect(res.status).toBe(409);
    expect(res.body.title).toMatch(/not confirmed/);
  });

  it('classifies by occupation from the reference data; the family follows; guidance shows its source', async () => {
    const h = await hrA();
    expect(
      (
        await http()
          .put(v('/classification'))
          .set('Authorization', h)
          .send({ occupationCode: 'nope' })
      ).status,
    ).toBe(400);
    const res = await http()
      .put(v('/classification'))
      .set('Authorization', h)
      .send({ occupationCode: 'acc.accountant' });
    expect(res.status).toBe(200);
    expect(res.body.classification).toMatchObject({
      occupation: { code: 'acc.accountant', nameAr: 'محاسب' },
      jobFamily: { code: 'acc', nameAr: 'المحاسبة والمالية' },
      localization: { ratioPercent: 30, guidanceOnly: true },
    });
    expect(res.body.classification.localization.source).toMatch(/not an official/i);
  });

  it('confirmation needs at least one required skill from the reference data', async () => {
    const h = await hrA();
    expect((await http().post(v('/confirm')).set('Authorization', h)).status).toBe(400);
    const unknown = await http()
      .put(v('/skills'))
      .set('Authorization', h)
      .send({ skills: [{ code: 'made.up', importance: 'required', source: 'added' }] });
    expect(unknown.status).toBe(400);
    // T-05-06 provenance: «extracted» only for a current extraction suggestion, never on the client's word.
    const claimed = await http()
      .put(v('/skills'))
      .set('Authorization', h)
      .send({
        skills: [{ code: 'acc.recon', importance: 'required', source: 'extracted', evidence: 'x' }],
      });
    expect(claimed.status).toBe(400);
    const res = await http()
      .put(v('/skills'))
      .set('Authorization', h)
      .send({
        skills: [
          { code: 'acc.gl', importance: 'required', source: 'added' },
          {
            code: 'acc.recon',
            importance: 'required',
            source: 'added',
            evidence: 'التسويات البنكية الشهرية',
          },
          { code: 'acc.erp', importance: 'preferred', source: 'added' },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.skills.map((s: { code: string }) => s.code)).toEqual([
      'acc.gl',
      'acc.recon',
      'acc.erp',
    ]);
    expect(res.body.skills[1]).toMatchObject({
      nameAr: 'التسويات البنكية',
      evidence: 'التسويات البنكية الشهرية',
    });
    const c = await http().post(v('/confirm')).set('Authorization', h);
    expect(c.status).toBe(200);
    expect(c.body.confirmedAt).toBeTruthy();
    expect(c.body.readiness.gaps).toEqual(['not_published']);
  });

  it('publishes, announces readiness for matching and records the timeline', async () => {
    const res = await http()
      .post(v('/publish'))
      .set('Authorization', await hrA());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'published',
      readiness: { readyForMatching: true, gaps: [] },
    });
    expect(await topics()).toEqual(['vacancy.published', 'vacancy.ready_for_matching'].sort());
  });

  it('editing the description of a published vacancy withdraws the confirmation until it is renewed', async () => {
    const h = await hrA();
    let res = await http()
      .patch(v())
      .set('Authorization', h)
      .send({ description: `${DESCRIPTION} ويفضّل الإلمام بضريبة القيمة المضافة.` });
    expect(res.body.confirmedAt).toBeNull();
    expect(res.body.readiness.gaps).toEqual(['not_confirmed']);
    // Editing fields that do not feed skills keeps the confirmation.
    await http().post(v('/confirm')).set('Authorization', h);
    res = await http().patch(v()).set('Authorization', h).send({ city: 'جدة' });
    expect(res.body.confirmedAt).toBeTruthy();
    expect(await topics()).toEqual(
      [
        'vacancy.published',
        'vacancy.ready_for_matching',
        'vacancy.reconfirmation_required',
        'vacancy.ready_for_matching',
      ].sort(),
    );
  });

  it('pauses, resumes and closes with a reason; a closed vacancy stays closed', async () => {
    const h = await hrA();
    expect((await http().post(v('/pause')).set('Authorization', h)).body.status).toBe('paused');
    expect((await http().post(v('/resume')).set('Authorization', h)).body.status).toBe('published');
    expect((await http().post(v('/close')).set('Authorization', h).send({})).status).toBe(400);
    const closed = await http()
      .post(v('/close'))
      .set('Authorization', h)
      .send({ reason: 'شُغلت الوظيفة' });
    expect(closed.body).toMatchObject({ status: 'closed', closeReason: 'شُغلت الوظيفة' });
    expect((await http().post(v('/resume')).set('Authorization', h)).status).toBe(409);
    expect((await http().patch(v()).set('Authorization', h).send({ city: 'الدمام' })).status).toBe(
      409,
    );
    expect(closed.body.history.map((x: { toStatus: string }) => x.toStatus)).toEqual([
      'draft',
      'published',
      'paused',
      'published',
      'closed',
    ]);
    expect(await auditActions()).toEqual([
      'vacancy.created',
      'vacancy.updated',
      'vacancy.classified',
      'vacancy.skills_changed',
      'vacancy.confirmed',
      'vacancy.published',
      'vacancy.updated',
      'vacancy.confirmed',
      'vacancy.updated',
      'vacancy.paused',
      'vacancy.resumed',
      'vacancy.closed',
    ]);
  });

  it('an establishment that is not active cannot publish, even through direct SQL (BR-06)', async () => {
    const p = await as(DELEGATE_P, ['employer_delegate'], PENDING);
    const created = await http().post('/api/v1/vacancies').set('Authorization', p).send({
      title: 'فني دعم',
      description: DESCRIPTION,
      city: 'الرياض',
      contractType: 'full_time',
      experienceMin: 1,
    });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect(created.body.readiness.gaps).toContain('establishment_not_active');
    await http()
      .put(`/api/v1/vacancies/${id}/classification`)
      .set('Authorization', p)
      .send({ occupationCode: 'it.support_tech' });
    await http()
      .put(`/api/v1/vacancies/${id}/skills`)
      .set('Authorization', p)
      .send({ skills: [{ code: 'it.helpdesk', importance: 'required', source: 'added' }] });
    expect(
      (await http().post(`/api/v1/vacancies/${id}/confirm`).set('Authorization', p)).status,
    ).toBe(200);
    const res = await http().post(`/api/v1/vacancies/${id}/publish`).set('Authorization', p);
    expect(res.status).toBe(409);
    expect(res.body.title).toMatch(/establishment is not active/);
    await expect(
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'employer_delegate', true),
                        set_config('app.establishment_id', ${PENDING}, true)`;
        await tx`UPDATE core.vacancies SET status = 'published' WHERE id = ${id}`;
      }),
    ).rejects.toThrow(/establishment is pending/);
  });

  it('rejected and suspended establishments cannot publish either (A-6)', async () => {
    for (const est of [REJECTED, SUSPENDED]) {
      const t = await as(randomUUID(), ['employer_delegate'], est);
      const created = await http().post('/api/v1/vacancies').set('Authorization', t).send({
        title: 'فني دعم',
        description: DESCRIPTION,
        city: 'الرياض',
        contractType: 'full_time',
        experienceMin: 1,
      });
      expect(created.status).toBe(201);
      const id = created.body.id;
      await http()
        .put(`/api/v1/vacancies/${id}/classification`)
        .set('Authorization', t)
        .send({ occupationCode: 'it.support_tech' });
      await http()
        .put(`/api/v1/vacancies/${id}/skills`)
        .set('Authorization', t)
        .send({ skills: [{ code: 'it.helpdesk', importance: 'required', source: 'added' }] });
      await http().post(`/api/v1/vacancies/${id}/confirm`).set('Authorization', t);
      const res = await http().post(`/api/v1/vacancies/${id}/publish`).set('Authorization', t);
      expect(res.status).toBe(409);
      expect(res.body.title).toMatch(/establishment is not active/);
    }
  });

  it('the database refuses unlisted transitions and moves between establishments', async () => {
    await expect(
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'platform_admin', true)`;
        await tx`UPDATE core.vacancies SET status = 'draft' WHERE id = ${vacancyId}`;
      }),
    ).rejects.toThrow(/not allowed/);
    await expect(
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'platform_admin', true)`;
        await tx`UPDATE core.vacancies SET establishment_id = ${B} WHERE id = ${vacancyId}`;
      }),
    ).rejects.toThrow(/cannot move/);
  });

  it('returns editor options from configuration', async () => {
    const res = await http()
      .get('/api/v1/vacancies/settings')
      .set('Authorization', await delegateA());
    expect(res.body).toMatchObject({
      contractTypes: ['full_time', 'part_time', 'temporary'],
      descriptionMinLength: 80,
    });
    expect(res.body.hrScope).toBeUndefined();
  });
});
