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
const SEEKER = randomUUID();
const OTHER = randomUUID();

describe.skipIf(!hasDb)(
  'seeker profile and skills (T-04-07, T-04-09, C2.1, C2.5, N9, J-SK-1)',
  () => {
    let db: TestDb;
    let app: INestApplication;
    let kit: TokenKit;
    let matchingVersion = 1;

    beforeAll(async () => {
      db = await openTestDb();
      kit = await tokenKit();
      const published =
        await db.owner`SELECT 1 FROM ref.taxonomy_versions WHERE status = 'published'`;
      if (published.length === 0) {
        const d = JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;
        d.version.code = `prof-test-${randomUUID().slice(0, 8)}`;
        await new ReferenceImporter().import(db.owner, d, { publish: true });
      }
      const [v] = await db.owner<{ version: number }[]>`
      SELECT version FROM core.consent_purpose_versions WHERE purpose_code = 'matching' AND status = 'published'`;
      matchingVersion = v!.version;
      app = await buildApp(kit.verifier, db.app);
    });
    afterAll(async () => {
      await app?.close();
      await db?.close();
    });

    const http = () => request(app.getHttpServer());
    const seeker = async () => `Bearer ${await kit.sign(claims(SEEKER, ['seeker']))}`;
    const other = async () => `Bearer ${await kit.sign(claims(OTHER, ['seeker']))}`;

    it('offers the configured lists to the seeker only', async () => {
      const res = await http()
        .get('/api/v1/me/profile/settings')
        .set('Authorization', await seeker());
      expect(res.status).toBe(200);
      expect(res.body.contractTypes).toContain('full_time');
      expect(res.body.qualificationLevels.length).toBeGreaterThan(0);
      const employer = `Bearer ${await kit.sign(claims(OTHER, ['employer_delegate']))}`;
      expect(
        (await http().get('/api/v1/me/profile/settings').set('Authorization', employer)).status,
      ).toBe(403);
    });

    it('starts empty and explains what is missing', async () => {
      const res = await http()
        .get('/api/v1/me/profile')
        .set('Authorization', await seeker());
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        fullName: null,
        skills: [],
        readiness: { matchEligible: false },
      });
      expect(res.body.readiness.gaps).toEqual([
        'no_confirmed_skills',
        'matching_consent_missing',
        'experience_or_qualification_missing',
      ]);
    });

    it('stores name and email encrypted, never in plain text, audit or logs', async () => {
      const res = await http()
        .patch('/api/v1/me/profile')
        .set('Authorization', await seeker())
        .send({
          fullName: 'سارة التجريبية',
          email: 'sara.synthetic@example.test',
          city: 'الرياض',
          preferredContractTypes: ['full_time'],
          languages: [{ code: 'ar', level: 'native' }],
        });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        fullName: 'سارة التجريبية',
        email: 'sara.synthetic@example.test',
      });
      const [row] = await db.owner<{ full_name_enc: Buffer; email_enc: Buffer }[]>`
      SELECT full_name_enc, email_enc FROM core.person_identity WHERE user_id = ${SEEKER}`;
      expect(row!.full_name_enc.toString('utf8')).not.toContain('سارة');
      expect(row!.email_enc.toString('utf8')).not.toContain('sara.synthetic');
      const audit = await db.owner<{ payload: unknown }[]>`
      SELECT payload FROM audit.events WHERE actor_id = ${SEEKER} AND action = 'candidate.profile_updated'`;
      expect(JSON.stringify(audit)).not.toMatch(/سارة|sara\.synthetic/);
      expect(audit[0]!.payload).toEqual({
        fields: ['city', 'email', 'fullName', 'languages', 'preferredContractTypes'],
      });
    });

    it('refuses protected attributes and invalid values', async () => {
      const s = await seeker();
      expect(
        (await http().patch('/api/v1/me/profile').set('Authorization', s).send({ gender: 'f' }))
          .status,
      ).toBe(400);
      expect(
        (
          await http()
            .post('/api/v1/me/profile/experiences')
            .set('Authorization', s)
            .send({ title: 'x', start: '2020-05', end: '2019-01' })
        ).status,
      ).toBe(400);
    });

    it('adds, updates and removes experiences and qualifications', async () => {
      const s = await seeker();
      let res = await http()
        .post('/api/v1/me/profile/experiences')
        .set('Authorization', s)
        .send({ title: 'محاسب', employerName: 'شركة تجريبية', start: '2019-03', current: true });
      expect(res.status).toBe(201);
      const id = res.body.experiences[0].id;
      expect(res.body.experiences[0]).toMatchObject({ start: '2019-03', end: null, current: true });
      res = await http()
        .put(`/api/v1/me/profile/experiences/${id}`)
        .set('Authorization', s)
        .send({ title: 'محاسب أول', start: '2019-03', end: '2024-02' });
      expect(res.body.experiences[0]).toMatchObject({
        title: 'محاسب أول',
        end: '2024-02',
        current: false,
      });
      res = await http()
        .post('/api/v1/me/profile/qualifications')
        .set('Authorization', s)
        .send({ level: 'bachelor', field: 'المحاسبة', year: 2018 });
      expect(res.body.qualifications).toHaveLength(1);
      const q = res.body.qualifications[0].id;
      res = await http()
        .post('/api/v1/me/profile/experiences')
        .set('Authorization', s)
        .send({ title: 'مساعد محاسب', start: '2017-01', end: '2019-02' });
      const second = res.body.experiences.find(
        (e: { title: string }) => e.title === 'مساعد محاسب',
      ).id;
      res = await http().delete(`/api/v1/me/profile/experiences/${second}`).set('Authorization', s);
      expect(res.body.experiences).toHaveLength(1);
      // Another person cannot touch these rows (404).
      const o = await other();
      expect(
        (await http().delete(`/api/v1/me/profile/qualifications/${q}`).set('Authorization', o))
          .status,
      ).toBe(404);
      expect(
        (
          await http()
            .put(`/api/v1/me/profile/experiences/${id}`)
            .set('Authorization', o)
            .send({ title: 'x', start: '2020-01' })
        ).status,
      ).toBe(404);
      expect(
        (await http().get('/api/v1/me/profile').set('Authorization', o)).body.experiences,
      ).toEqual([]);
    });

    it('edits skills from the reference data with provenance, then confirms them', async () => {
      const s = await seeker();
      expect((await http().post('/api/v1/me/skills/confirm').set('Authorization', s)).status).toBe(
        400,
      );
      expect(
        (
          await http()
            .put('/api/v1/me/skills')
            .set('Authorization', s)
            .send({ skills: ['made.up'] })
        ).status,
      ).toBe(400);
      // An extracted skill (as A03 will write it in increment 3) keeps its provenance through edits.
      await db.owner`INSERT INTO core.candidate_skills (user_id, skill_code, source, source_span, confidence, taxonomy_version)
      VALUES (${SEEKER}, 'acc.recon', 'extracted', 'أعددت التسويات البنكية الشهرية', 0.62, 'fixture')`;
      let res = await http()
        .put('/api/v1/me/skills')
        .set('Authorization', s)
        .send({ skills: ['acc.recon', 'acc.gl', 'acc.vat'] });
      expect(res.status).toBe(200);
      const recon = res.body.skills.find((x: { code: string }) => x.code === 'acc.recon');
      expect(recon).toMatchObject({
        source: 'extracted',
        evidence: 'أعددت التسويات البنكية الشهرية',
        confidence: 0.62,
      });
      expect(res.body.skills.find((x: { code: string }) => x.code === 'acc.gl')).toMatchObject({
        source: 'self_added',
        nameAr: 'المحاسبة العامة',
      });
      res = await http()
        .put('/api/v1/me/skills')
        .set('Authorization', s)
        .send({ skills: ['acc.recon', 'acc.gl'] });
      expect(res.body.skills).toHaveLength(2);
      res = await http().post('/api/v1/me/skills/confirm').set('Authorization', s);
      expect(res.status).toBe(200);
      expect(res.body.skillsConfirmedAt).toBeTruthy();
      expect(res.body.readiness).toEqual({
        matchEligible: false,
        gaps: ['matching_consent_missing'],
      });
      const outbox = await db.owner<{ payload: { skills: string[] } }[]>`
      SELECT payload FROM outbox.messages WHERE topic = 'candidate.skills_changed' AND payload->>'userId' = ${SEEKER}`;
      expect(outbox.map((o) => o.payload.skills)).toEqual([['acc.gl', 'acc.recon']]);
      const actions = await db.owner<{ action: string; payload: unknown }[]>`
      SELECT action, payload FROM audit.events WHERE actor_id = ${SEEKER} AND action LIKE 'candidate.skills%'
      ORDER BY chain_seq`;
      expect(actions.map((a) => a.action)).toEqual([
        'candidate.skills_edited',
        'candidate.skills_edited',
        'candidate.skills_confirmed',
      ]);
      expect(actions[1]!.payload).toEqual({ added: [], removed: ['acc.vat'] });
    });

    it('becomes match-eligible with the matching consent; editing skills withdraws the confirmation', async () => {
      const s = await seeker();
      await http()
        .post('/api/v1/me/consents')
        .set('Authorization', s)
        .send({ decisions: [{ purpose: 'matching', version: matchingVersion, granted: true }] });
      let res = await http().get('/api/v1/me/profile').set('Authorization', s);
      expect(res.body.readiness).toEqual({ matchEligible: true, gaps: [] });
      res = await http()
        .put('/api/v1/me/skills')
        .set('Authorization', s)
        .send({ skills: ['acc.recon'] });
      expect(res.body.skillsConfirmedAt).toBeNull();
      expect(res.body.readiness.matchEligible).toBe(false);
    });

    it('person isolation holds in SQL, and protected attributes have no column at all', async () => {
      const rows = await db.app.begin(async (tx) => {
        await tx`SELECT set_config('app.role', 'seeker', true), set_config('app.user_id', ${OTHER}, true)`;
        return tx`SELECT user_id FROM core.candidate_skills WHERE user_id = ${SEEKER}
        UNION ALL SELECT user_id FROM core.person_identity WHERE user_id = ${SEEKER}`;
      });
      expect(rows).toHaveLength(0);
      const cols = await db.owner<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_schema = 'core'
        AND (table_name LIKE 'candidate%' OR table_name = 'person_identity')`;
      const names = cols.map((c) => c.column_name).join(' ');
      expect(names).not.toMatch(/gender|birth|age\b|nationality|marital|religion/);
    });

    it('only seekers reach their profile', async () => {
      const e = `Bearer ${await kit.sign(claims(randomUUID(), ['employer_hr'], randomUUID()))}`;
      expect((await http().get('/api/v1/me/profile').set('Authorization', e)).status).toBe(403);
    });
  },
);
