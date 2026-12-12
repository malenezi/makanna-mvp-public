import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withContext } from '../../src/db/tenant';
import { ConsentService } from '../../src/modules/privacy';
import { AuditWriter } from '../../src/modules/audit';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';

const SEEKER = randomUUID();
const OTHER = randomUUID();
const ADMIN = randomUUID();
const V: Record<string, number> = {};

describe.skipIf(!hasDb)(
  'consents (T-04-06, C7.1, C7.2, C2.7, BR-05, J-SK-1 step 4, J-SK-4)',
  () => {
    let db: TestDb;
    let app: INestApplication;
    let kit: TokenKit;
    const guard = () => new ConsentService(db.app, new AuditWriter());

    beforeAll(async () => {
      db = await openTestDb();
      kit = await tokenKit();
      app = await buildApp(kit.verifier, db.app);
      // The shared test database may hold newer texts from earlier runs: use the current versions.
      const rows = await db.owner<{ purpose_code: string; version: number }[]>`
      SELECT purpose_code, version FROM core.consent_purpose_versions WHERE status = 'published'`;
      for (const r of rows) V[r.purpose_code] = r.version;
    });
    afterAll(async () => {
      await app?.close();
      await db?.close();
    });

    const http = () => request(app.getHttpServer());
    const as = async (sub: string, roles: string[]) =>
      `Bearer ${await kit.sign(claims(sub, roles))}`;
    const seeker = () => as(SEEKER, ['seeker']);
    const isGranted = (user: string, purpose: string) =>
      withContext(db.app, { userId: null, role: 'system', establishmentId: null }, (tx) =>
        guard().isGranted(tx, user, purpose),
      );

    it('shows every purpose with its current bilingual text and no decision yet', async () => {
      const res = await http()
        .get('/api/v1/me/consents')
        .set('Authorization', await seeker());
      expect(res.status).toBe(200);
      expect(res.body.purposes.map((p: { purpose: string }) => p.purpose)).toEqual([
        'cv_processing',
        'matching',
        'share_with_employer',
        'notifications_sms',
        'notifications_email',
      ]);
      const m = res.body.purposes[1];
      expect(m).toMatchObject({
        state: 'none',
        current: { version: V.matching, provisional: true },
      });
      expect(m.current.title.ar).toBe('مطابقتك مع الوظائف');
      expect(m.current.without.en).toMatch(/not be matched/);
      expect(res.body.firstRunComplete).toBe(false);
    });

    it('nothing is processed before consent: the guard refuses', async () => {
      expect(await isGranted(SEEKER, 'cv_processing')).toBe(false);
      expect(await isGranted(SEEKER, 'matching')).toBe(false);
    });

    it('records grants and declines with the text version shown (SK-01)', async () => {
      const s = await seeker();
      const res = await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({
          decisions: [
            { purpose: 'cv_processing', version: V.cv_processing!, granted: true },
            { purpose: 'matching', version: V.matching!, granted: true },
            { purpose: 'share_with_employer', version: V.share_with_employer!, granted: true },
            { purpose: 'notifications_sms', version: V.notifications_sms!, granted: false },
            { purpose: 'notifications_email', version: V.notifications_email!, granted: true },
          ],
        });
      expect(res.status).toBe(200);
      expect(res.body.firstRunComplete).toBe(true);
      const states = Object.fromEntries(
        res.body.purposes.map((p: { purpose: string; state: string }) => [p.purpose, p.state]),
      );
      expect(states).toEqual({
        cv_processing: 'granted',
        matching: 'granted',
        share_with_employer: 'granted',
        notifications_sms: 'declined',
        notifications_email: 'granted',
      });
      expect(await isGranted(SEEKER, 'matching')).toBe(true);
      expect(await isGranted(SEEKER, 'notifications_sms')).toBe(false);
    });

    it('a repeated submission records nothing new', async () => {
      const s = await seeker();
      const before = (await http().get('/api/v1/me/consents/history').set('Authorization', s)).body
        .items.length;
      await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'matching', version: V.matching!, granted: true }] });
      const after = (await http().get('/api/v1/me/consents/history').set('Authorization', s)).body
        .items.length;
      expect(after).toBe(before);
    });

    it('refuses a stale text version and unknown purposes', async () => {
      const s = await seeker();
      const stale = await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'matching', version: 999999, granted: true }] });
      expect(stale.status).toBe(409);
      const unknown = await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'marketing', version: 1, granted: true }] });
      expect(unknown.status).toBe(400);
    });

    it('withdrawal is recorded, dated, effective within 24 hours, audited and announced (SK-12)', async () => {
      const s = await seeker();
      const res = await http()
        .post('/api/v1/me/consents/matching/withdraw')
        .set('Authorization', s);
      expect(res.status).toBe(200);
      const m = res.body.purposes.find((p: { purpose: string }) => p.purpose === 'matching');
      expect(m.state).toBe('withdrawn');
      const hours =
        (new Date(m.withdrawalEffectiveBy).getTime() - new Date(m.stateAt).getTime()) / 3.6e6;
      expect(hours).toBeCloseTo(24, 3);
      expect(await isGranted(SEEKER, 'matching')).toBe(false);
      expect(
        (await http().post('/api/v1/me/consents/matching/withdraw').set('Authorization', s)).status,
      ).toBe(409);
      expect(
        (await http().post('/api/v1/me/consents/nothing/withdraw').set('Authorization', s)).status,
      ).toBe(404);

      const history = (await http().get('/api/v1/me/consents/history').set('Authorization', s)).body
        .items;
      expect(history[0]).toMatchObject({
        purpose: 'matching',
        version: V.matching,
        action: 'withdrawn',
      });
      const audit = await db.owner<
        { action: string; actor_role: string; payload: { purpose: string } }[]
      >`
      SELECT action, actor_role, payload FROM audit.events
      WHERE actor_id = ${SEEKER} AND action LIKE 'consent.%' ORDER BY chain_seq`;
      expect(audit.map((a) => `${a.action}:${a.payload.purpose}`)).toEqual([
        'consent.granted:cv_processing',
        'consent.granted:matching',
        'consent.granted:share_with_employer',
        'consent.declined:notifications_sms',
        'consent.granted:notifications_email',
        'consent.withdrawn:matching',
      ]);
      const outbox = await db.owner<{ topic: string; payload: { effectiveBy?: string } }[]>`
      SELECT topic, payload FROM outbox.messages WHERE payload->>'userId' = ${SEEKER} AND topic = 'consent.withdrawn'`;
      expect(outbox).toHaveLength(1);
      expect(outbox[0]!.payload.effectiveBy).toBeTruthy();
    });

    it('re-granting after withdrawal restores processing', async () => {
      const s = await seeker();
      await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'matching', version: V.matching!, granted: true }] });
      expect(await isGranted(SEEKER, 'matching')).toBe(true);
    });

    it("one person never sees or writes another's consents", async () => {
      const o = await as(OTHER, ['seeker']);
      const res = await http().get('/api/v1/me/consents/history').set('Authorization', o);
      expect(res.body.items).toEqual([]);
      const rows = await db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${OTHER}, true)`;
        return tx`SELECT id FROM core.consent_records WHERE user_id = ${SEEKER}`;
      });
      expect(rows).toHaveLength(0);
      await expect(
        db.app.begin(async (tx) => {
          await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${OTHER}, true)`;
          await tx`INSERT INTO core.consent_records (user_id, purpose_code, version, action)
          VALUES (${SEEKER}, 'matching', 1, 'withdrawn')`;
        }),
      ).rejects.toThrow(/row-level security/);
    });

    it('records are append-only for the application', async () => {
      await expect(
        db.app.begin(async (tx) => {
          await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${SEEKER}, true)`;
          await tx`UPDATE core.consent_records SET action = 'granted' WHERE user_id = ${SEEKER}`;
        }),
      ).rejects.toThrow(/permission denied/);
      await expect(
        db.app.begin(async (tx) => {
          await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${SEEKER}, true)`;
          await tx`DELETE FROM core.consent_records WHERE user_id = ${SEEKER}`;
        }),
      ).rejects.toThrow(/permission denied/);
    });

    it('only seekers use their consents; employers get 403', async () => {
      const e = await as(randomUUID(), ['employer_delegate']);
      expect((await http().get('/api/v1/me/consents').set('Authorization', e)).status).toBe(403);
    });

    it('a new text version keeps earlier grants valid and offers the new text (AD-08)', async () => {
      const a = await as(ADMIN, ['platform_admin']);
      const body = {
        titleAr: 'مطابقتك مع الوظائف',
        titleEn: 'Match you with vacancies',
        allowsAr: 'نص تجريبي محدّث.',
        allowsEn: 'Updated sample text.',
        withoutAr: 'لن يدخل ملفك في المطابقة.',
        withoutEn: 'Your profile will not be matched.',
        bodyAr: 'النص الكامل المحدّث.',
        bodyEn: 'Updated full text.',
        provisional: true,
        reason: 'توضيح مدة الاحتفاظ',
      };
      expect(
        (
          await http()
            .post('/api/v1/admin/consent-purposes/matching/versions')
            .set('Authorization', a)
            .send({ ...body, reason: '' })
        ).status,
      ).toBe(400);
      const res = await http()
        .post('/api/v1/admin/consent-purposes/matching/versions')
        .set('Authorization', a)
        .send(body);
      expect(res.status).toBe(201);
      const v = res.body.version;
      const mine = (
        await http()
          .get('/api/v1/me/consents')
          .set('Authorization', await seeker())
      ).body;
      const m = mine.purposes.find((p: { purpose: string }) => p.purpose === 'matching');
      expect(m).toMatchObject({ state: 'granted', stateVersion: v - 1, newerTextAvailable: true });
      expect(m.current.version).toBe(v);
      expect(await isGranted(SEEKER, 'matching')).toBe(true);
      const list = await http().get('/api/v1/admin/consent-purposes').set('Authorization', a);
      expect(list.body.items[1].versions[0]).toMatchObject({ version: v, status: 'published' });
      expect(
        (
          await http()
            .get('/api/v1/admin/consent-purposes')
            .set('Authorization', await seeker())
        ).status,
      ).toBe(403);
    });
  },
);
