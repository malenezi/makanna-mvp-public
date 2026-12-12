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

const SAMPLE = resolve(__dirname, '../../../../data/reference/dev-sample-v0/taxonomy.json');
const ADMIN = randomUUID();
const DELEGATE = randomUUID();
const HR = randomUUID();
const OTHER_DELEGATE = randomUUID();
// A fresh synthetic CR number per run: the shared test database keeps earlier runs.
const CR = String(1_000_000_000 + Math.floor(Math.random() * 8_999_999_999));
const toArabicDigits = (s: string) =>
  s.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)));

const COMPLETE = {
  nameEn: 'Horizon Trading (synthetic)',
  crNumber: toArabicDigits(CR),
  economicActivityCode: 'G',
  sizeBand: 'small',
  city: 'الرياض',
  contactName: 'سارة التجريبية',
  contactEmail: 'sara@example.test',
};

describe.skipIf(!hasDb)('establishments (T-04-05, C3.1, C1.7, J-EM-1)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  let estId: string;
  let otherId: string;

  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    // Economic activities come from the published reference version (M05).
    const published =
      await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE status = 'published'`;
    if (published.length === 0) {
      const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
      d.version.code = `est-test-${randomUUID().slice(0, 8)}`;
      await new ReferenceImporter().import(db.owner, d, { publish: true });
    }
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const http = () => request(app.getHttpServer());
  const bearer = async (sub: string, roles: string[], est?: string) =>
    `Bearer ${await kit.sign(claims(sub, roles, est))}`;
  const admin = () => bearer(ADMIN, ['platform_admin']);
  const delegate = () => bearer(DELEGATE, ['employer_delegate'], estId);
  const hr = () => bearer(HR, ['employer_hr'], estId);
  const other = () => bearer(OTHER_DELEGATE, ['employer_delegate'], otherId);

  async function auditActions(id: string) {
    const rows = await db.owner<{ action: string; actor_role: string; payload: unknown }[]>`
      SELECT action, actor_role, payload FROM audit.events
      WHERE entity_type = 'establishment' AND entity_id = ${id} ORDER BY chain_seq`;
    return rows;
  }

  it('the administrator creates establishments in draft', async () => {
    const res = await http()
      .post('/api/v1/establishments')
      .set('Authorization', await admin())
      .send({ nameAr: 'شركة الأفق التجريبية' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'draft', nameAr: 'شركة الأفق التجريبية' });
    estId = res.body.id;
    const b = await http()
      .post('/api/v1/establishments')
      .set('Authorization', await admin())
      .send({ nameAr: 'منشأة أخرى تجريبية' });
    otherId = b.body.id;
    expect((await auditActions(estId)).map((a) => a.action)).toEqual(['establishment.created']);
  });

  it('only the administrator creates, lists and decides', async () => {
    const d = await delegate();
    expect(
      (await http().post('/api/v1/establishments').set('Authorization', d).send({ nameAr: 'س' }))
        .status,
    ).toBe(403);
    expect((await http().get('/api/v1/establishments').set('Authorization', d)).status).toBe(403);
    expect(
      (await http().post(`/api/v1/establishments/${estId}/activate`).set('Authorization', d))
        .status,
    ).toBe(403);
  });

  it('refuses submission until every registration field is present', async () => {
    const res = await http()
      .post(`/api/v1/establishments/${estId}/submit`)
      .set('Authorization', await delegate());
    expect(res.status).toBe(400);
    expect(res.body.title).toMatch(/crNumber/);
  });

  it('the delegate completes registration data (format checks, reference codes)', async () => {
    const d = await delegate();
    const bad = await http()
      .patch(`/api/v1/establishments/${estId}`)
      .set('Authorization', d)
      .send({ crNumber: '12', status: 'active' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    const unknownActivity = await http()
      .patch(`/api/v1/establishments/${estId}`)
      .set('Authorization', d)
      .send({ economicActivityCode: 'ZZ' });
    expect(unknownActivity.status).toBe(400);
    const ok = await http()
      .patch(`/api/v1/establishments/${estId}`)
      .set('Authorization', d)
      .send(COMPLETE);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ crNumber: CR, sizeBand: 'small', status: 'draft' });
    expect(ok.body.duplicateCrCount).toBeUndefined();
    const audit = (await auditActions(estId)).at(-1)!;
    expect(audit.action).toBe('establishment.updated');
    // Field names only: contact details never enter the audit trail.
    expect(JSON.stringify(audit.payload)).not.toContain('sara@');
    expect(JSON.stringify(audit.payload)).not.toContain('سارة');
  });

  it('the HR officer reads but cannot edit or submit', async () => {
    const h = await hr();
    expect(
      (await http().get(`/api/v1/establishments/${estId}`).set('Authorization', h)).status,
    ).toBe(200);
    expect(
      (
        await http()
          .patch(`/api/v1/establishments/${estId}`)
          .set('Authorization', h)
          .send({ city: 'جدة' })
      ).status,
    ).toBe(403);
    expect(
      (await http().post(`/api/v1/establishments/${estId}/submit`).set('Authorization', h)).status,
    ).toBe(403);
  });

  it('another establishment sees nothing and changes nothing (404, never 403)', async () => {
    const o = await other();
    expect(
      (await http().get(`/api/v1/establishments/${estId}`).set('Authorization', o)).status,
    ).toBe(404);
    expect(
      (
        await http()
          .patch(`/api/v1/establishments/${estId}`)
          .set('Authorization', o)
          .send({ city: 'جدة' })
      ).status,
    ).toBe(404);
    expect(
      (await http().post(`/api/v1/establishments/${estId}/submit`).set('Authorization', o)).status,
    ).toBe(404);
    // Direct SQL with the application role and the other tenant's context: no row.
    const rows = await db.app.begin(async (tx) => {
      await tx`SELECT set_config('app.role', 'employer_delegate', true),
                      set_config('app.establishment_id', ${otherId}, true)`;
      return tx`SELECT id FROM core.establishments WHERE id = ${estId}`;
    });
    expect(rows).toHaveLength(0);
  });

  it('submit, reject with reason, resubmit, activate: each audited and announced', async () => {
    const d = await delegate();
    const a = await admin();
    let res = await http().post(`/api/v1/establishments/${estId}/submit`).set('Authorization', d);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.submittedAt).toBeTruthy();

    res = await http()
      .post(`/api/v1/establishments/${estId}/reject`)
      .set('Authorization', a)
      .send({});
    expect(res.status).toBe(400);
    res = await http()
      .post(`/api/v1/establishments/${estId}/reject`)
      .set('Authorization', a)
      .send({ reason: 'رقم السجل لا يطابق اسم المنشأة' });
    expect(res.body).toMatchObject({
      status: 'rejected',
      statusReason: 'رقم السجل لا يطابق اسم المنشأة',
    });

    // The delegate sees the reason, edits and resubmits.
    res = await http().get(`/api/v1/establishments/${estId}`).set('Authorization', d);
    expect(res.body.statusReason).toBe('رقم السجل لا يطابق اسم المنشأة');
    await http()
      .patch(`/api/v1/establishments/${estId}`)
      .set('Authorization', d)
      .send({ nameAr: 'شركة الأفق للتجارة التجريبية' });
    res = await http().post(`/api/v1/establishments/${estId}/submit`).set('Authorization', d);
    expect(res.body).toMatchObject({ status: 'pending', statusReason: null });

    const list = await http().get('/api/v1/establishments?status=pending').set('Authorization', a);
    expect(list.body.items.map((e: { id: string }) => e.id)).toContain(estId);
    expect(list.body.items.find((e: { id: string }) => e.id === estId).duplicateCrCount).toBe(0);

    res = await http().post(`/api/v1/establishments/${estId}/activate`).set('Authorization', a);
    expect(res.body).toMatchObject({ status: 'active' });
    expect(res.body.activatedAt).toBeTruthy();

    const audit = await auditActions(estId);
    expect(audit.map((x) => x.action).filter((x) => x !== 'establishment.updated')).toEqual([
      'establishment.created',
      'establishment.submitted',
      'establishment.rejected',
      'establishment.submitted',
      'establishment.activated',
    ]);
    const rejected = audit.find((x) => x.action === 'establishment.rejected')!;
    expect(rejected.actor_role).toBe('platform_admin');
    expect(rejected.payload).toMatchObject({
      from: 'pending',
      to: 'rejected',
      reason: 'رقم السجل لا يطابق اسم المنشأة',
    });
    const outbox = await db.owner<{ topic: string }[]>`
      SELECT topic FROM outbox.messages WHERE establishment_id = ${estId} ORDER BY created_at, id`;
    expect(outbox.map((o) => o.topic)).toEqual([
      'establishment.submitted',
      'establishment.rejected',
      'establishment.submitted',
      'establishment.activated',
    ]);
  });

  it('refuses moves outside the transition table with 409', async () => {
    const a = await admin();
    expect(
      (await http().post(`/api/v1/establishments/${estId}/activate`).set('Authorization', a))
        .status,
    ).toBe(409);
    expect(
      (
        await http()
          .post(`/api/v1/establishments/${estId}/submit`)
          .set('Authorization', await delegate())
      ).status,
    ).toBe(409);
    expect(
      (
        await http()
          .post(`/api/v1/establishments/${otherId}/reject`)
          .set('Authorization', a)
          .send({ reason: 'سبب كافٍ' })
      ).status,
    ).toBe(409);
  });

  it('suspends with a reason, blocks edits while suspended, and reinstates', async () => {
    const a = await admin();
    let res = await http()
      .post(`/api/v1/establishments/${estId}/suspend`)
      .set('Authorization', a)
      .send({ reason: 'اتصلوا على 0551234567' });
    expect(res.status).toBe(400);
    expect(res.body.title).toMatch(/personal data/);
    res = await http()
      .post(`/api/v1/establishments/${estId}/suspend`)
      .set('Authorization', a)
      .send({ reason: 'مراجعة امتثال دورية' });
    expect(res.body.status).toBe('suspended');
    const edit = await http()
      .patch(`/api/v1/establishments/${estId}`)
      .set('Authorization', await delegate())
      .send({ city: 'جدة' });
    expect(edit.status).toBe(409);
    res = await http().post(`/api/v1/establishments/${estId}/reinstate`).set('Authorization', a);
    expect(res.body).toMatchObject({ status: 'active', statusReason: null });
  });

  it('flags a second registration with the same CR for the administrator', async () => {
    await db.owner`UPDATE core.establishments SET cr_number = ${CR} WHERE id = ${otherId}`;
    const res = await http()
      .get(`/api/v1/establishments/${estId}`)
      .set('Authorization', await admin());
    expect(res.body.duplicateCrCount).toBe(1);
  });

  it('the database refuses an unlisted transition even for direct SQL', async () => {
    await expect(
      db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'platform_admin', true)`;
        await tx`UPDATE core.establishments SET status = 'draft' WHERE id = ${estId}`;
      }),
    ).rejects.toThrow(/not allowed/);
  });

  it('validates the list filter and hides malformed ids', async () => {
    const a = await admin();
    expect(
      (await http().get('/api/v1/establishments?status=open').set('Authorization', a)).status,
    ).toBe(400);
    expect(
      (await http().get('/api/v1/establishments/not-a-uuid').set('Authorization', a)).status,
    ).toBe(404);
    const s = await http()
      .get('/api/v1/establishments/settings')
      .set('Authorization', await delegate());
    expect(s.body.sizeBands).toEqual(['micro', 'small', 'medium', 'large']);
  });
});
