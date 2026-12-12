import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  InvalidDatasetError,
  ReferenceImporter,
  type TaxonomyDataset,
} from '../../src/modules/reference-data';
import { normalizeArabic } from '../../../../packages/i18n/src/normalize';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const RUN = randomUUID().slice(0, 8);

function dataset(code: string): TaxonomyDataset {
  const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
  d.version = { ...d.version, code };
  return d;
}

describe.skipIf(!hasDb)('reference data (T-04-03, T-04-04, C3.2, C3.3, C3.7)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  const importer = new ReferenceImporter();
  const v1 = `test-${RUN}-a`;
  const v2 = `test-${RUN}-b`;

  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const as = async (roles: string[], est?: string) =>
    `Bearer ${await kit.sign(claims(randomUUID(), roles, est))}`;
  const get = async (path: string, roles = ['seeker'], est?: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', await as(roles, est));

  it('folds Arabic spellings in SQL exactly as the web Combobox does', async () => {
    const samples = [
      'إدارةُ الموارد',
      'اداره',
      'مُسَيِّرات الرواتب',
      'مسـتودع',
      'آلة أو إبرة ٱلقمر',
      'مستوى',
      'مؤسسة وطنية',
      'هيئة',
      'الصف ١٢٣',
      '  Accounts   PAYABLE ',
    ];
    for (const s of samples) {
      const [r] = await db.owner<{ n: string }[]>`SELECT ref.normalize_ar(${s}) AS n`;
      expect(r!.n, s).toBe(normalizeArabic(s));
    }
  });

  it('refuses an invalid dataset and writes nothing', async () => {
    const bad = dataset(`test-${RUN}-bad`);
    bad.occupations[0]!.familyCode = 'missing';
    await expect(importer.import(db.owner, bad, { publish: true })).rejects.toBeInstanceOf(
      InvalidDatasetError,
    );
    const rows =
      await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE code = ${bad.version.code}`;
    expect(rows).toHaveLength(0);
  });

  it('imports and publishes a version, audited and announced', async () => {
    const r = await importer.import(db.owner, dataset(v1), { publish: true });
    expect(r.counts).toEqual({
      jobFamilies: 5,
      occupations: 10,
      skills: 30,
      economicActivities: 8,
      localizationDecisions: 3,
    });
    const audit = await db.owner<{ action: string; actor_role: string }[]>`
      SELECT action, actor_role FROM audit.events
      WHERE entity_type = 'taxonomy_version' AND entity_id = ${String(r.versionId)} ORDER BY chain_seq`;
    expect(audit.map((a) => a.action)).toEqual([
      'taxonomy.version_imported',
      'taxonomy.version_published',
    ]);
    expect(audit.every((a) => a.actor_role === 'system')).toBe(true);
    const outbox = await db.owner`
      SELECT 1 FROM outbox.messages WHERE topic = 'taxonomy.version_published'
        AND payload->>'code' = ${v1}`;
    expect(outbox).toHaveLength(1);
    await expect(importer.import(db.owner, dataset(v1), { publish: false })).rejects.toThrow(
      /already exists/,
    );
  });

  it('keeps readers on the published version until a draft is published', async () => {
    const draft = dataset(v2);
    // A new job family arrives through data alone (T-04-03 acceptance), no code change.
    draft.jobFamilies.push({ code: 'audit', nameAr: 'التدقيق', nameEn: 'Audit' });
    draft.skills.push({
      code: 'audit.internal',
      familyCode: 'audit',
      nameAr: 'التدقيق الداخلي',
      nameEn: 'Internal audit',
    });
    await importer.import(db.owner, draft, { publish: false });
    let res = await get('/api/v1/reference/skills?q=تدقيق');
    expect(res.body.items).toEqual([]);
    expect((await get('/api/v1/reference/version')).body.code).toBe(v1);

    await importer.publish(db.owner, v2);
    res = await get('/api/v1/reference/skills?q=تدقيق');
    expect(res.body.items.map((i: { code: string }) => i.code)).toEqual(['audit.internal']);
    const versions = await db.owner<{ code: string; status: string }[]>`
      SELECT code, status FROM ref.taxonomy_versions WHERE code IN (${v1}, ${v2}) ORDER BY code`;
    expect(versions).toEqual([
      { code: v1, status: 'retired' },
      { code: v2, status: 'published' },
    ]);
    await expect(importer.publish(db.owner, v2)).rejects.toThrow(/is published/);
    // Rollback: a retired version can be published again, then the newer one restored.
    await importer.publish(db.owner, v1);
    expect((await get('/api/v1/reference/version')).body.code).toBe(v1);
    await importer.publish(db.owner, v2);
    expect((await get('/api/v1/reference/version')).body.code).toBe(v2);
  });

  it('searches in Arabic regardless of hamza and ta marbuta, prefix matches first', async () => {
    const res = await get('/api/v1/reference/skills?q=اداره');
    expect(res.status).toBe(200);
    const names = res.body.items.map((i: { nameAr: string }) => i.nameAr);
    expect(names).toEqual(
      expect.arrayContaining(['إدارة الشبكات', 'إدارة الأداء', 'إدارة المستودعات']),
    );
    const sales = (await get('/api/v1/reference/skills?q=مبيعات')).body.items.map(
      (i: { nameAr: string }) => i.nameAr,
    );
    expect(sales.slice(0, 2).sort()).toEqual(['مبيعات التجزئة', 'مبيعات الشركات']);
    expect(sales).toContain('التنبؤ بالمبيعات');
  });

  it('searches in English and filters by family', async () => {
    const res = await get('/api/v1/reference/occupations?q=account', ['employer_hr'], randomUUID());
    expect(res.body.items.map((i: { code: string }) => i.code).sort()).toEqual([
      'acc.accountant',
      'acc.ap_clerk',
    ]);
    const itSkills = await get('/api/v1/reference/skills?family=it&limit=50', ['reviewer']);
    expect(itSkills.body.items).toHaveLength(6);
    expect(itSkills.body.items.every((i: { familyCode: string }) => i.familyCode === 'it')).toBe(
      true,
    );
    const fams = await get('/api/v1/reference/job-families', ['platform_admin']);
    expect(fams.body.items).toHaveLength(6);
    expect(fams.body.items.map((f: { code: string }) => f.code)).toContain('audit');
    const acts = await get(
      '/api/v1/reference/economic-activities?q=النقل',
      ['employer_delegate'],
      randomUUID(),
    );
    expect(acts.body.items).toEqual([
      { code: 'H', nameAr: 'النقل والتخزين', nameEn: 'Transportation and storage' },
    ]);
  });

  it('treats LIKE wildcards in the query as plain text', async () => {
    expect((await get('/api/v1/reference/skills?q=%25')).body.items).toEqual([]);
    expect((await get('/api/v1/reference/skills?q=_')).body.items).toEqual([]);
  });

  it('shows current localization guidance with its source, never a future one', async () => {
    const acc = (await get('/api/v1/reference/occupations/acc.accountant')).body;
    expect(acc).toMatchObject({
      code: 'acc.accountant',
      familyCode: 'acc',
      familyNameAr: 'المحاسبة والمالية',
      localization: {
        ratioPercent: 30,
        establishmentThreshold: 5,
        effectiveDate: '2026-01-01',
        sourceUpdated: '2026-12-01',
        guidanceOnly: true,
      },
    });
    expect(acc.localization.source).toMatch(/not an official/i);
    // log.coordinator's sample decision takes effect in June 2027.
    const log = (await get('/api/v1/reference/occupations/log.coordinator')).body;
    expect(log.localization).toBeNull();
    expect((await get('/api/v1/reference/occupations/nope')).status).toBe(404);
  });

  it('validates query parameters', async () => {
    expect((await get('/api/v1/reference/skills?limit=0')).status).toBe(400);
    expect((await get('/api/v1/reference/skills?limit=51')).status).toBe(400);
    expect((await get('/api/v1/reference/skills?family=a%20b')).status).toBe(400);
    const long = (await get(`/api/v1/reference/skills?q=${'ا'.repeat(101)}`)).body;
    expect(long.code).toBe('VALIDATION_FAILED');
  });

  it('requires sign-in and keeps reference data read-only for the application', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/reference/skills');
    expect(res.status).toBe(401);
    await expect(
      db.app`INSERT INTO ref.taxonomy_versions (code, label, source, sample) VALUES ('x', 'x', 'x', true)`,
    ).rejects.toThrow(/permission denied/);
    await expect(db.app`UPDATE ref.skills SET name_ar = 'x'`).rejects.toThrow(/permission denied/);
  });
});
