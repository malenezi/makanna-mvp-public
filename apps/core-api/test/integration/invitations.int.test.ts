import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config';
import { withContext } from '../../src/db/tenant';
import {
  APP_CONFIG,
  IDENTITY_DIRECTORY,
  INVITATION_SENDER,
  MemoryInvitationSender,
  RecordOnlyIdentityDirectory,
} from '../../src/modules/identity-access';
import { contactHash } from '../../src/modules/identity-access/domain/contact';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { TENANT_FIXTURES } from './tenant-fixtures';

const A = randomUUID();
const B = randomUUID();
const ADMIN = randomUUID();
const DELEGATE_A = randomUUID();
const DELEGATE_B = randomUUID();

describe.skipIf(!hasDb)('invitations (T-03-10, C1.8, SEC-06, OD-21)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;
  const sender = new MemoryInvitationSender();
  const directory = new RecordOnlyIdentityDirectory();

  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, A);
    await TENANT_FIXTURES['core.establishments']!.insert(db.owner, B);
    app = await buildApp(
      kit.verifier,
      db.app,
      [],
      [
        { token: INVITATION_SENDER, value: sender },
        { token: IDENTITY_DIRECTORY, value: directory },
      ],
    );
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const as = async (c: Record<string, unknown>) => `Bearer ${await kit.sign(c)}`;
  const admin = () => as(claims(ADMIN, ['platform_admin']));
  const delegateA = () => as(claims(DELEGATE_A, ['employer_delegate'], A));
  const http = () => request(app.getHttpServer());
  const lastToken = () => sender.sent.at(-1)!.link.split('/').at(-1)!;

  async function invite(auth: string, body: Record<string, unknown>) {
    return http().post('/api/v1/invitations').set('Authorization', auth).send(body);
  }

  it('the admin invites a delegate; the link is delivered, never returned, and no contact is stored', async () => {
    const res = await invite(await admin(), {
      role: 'employer_delegate',
      establishmentId: A,
      channel: 'email',
      contact: 'delegate.a@makanna.test',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      role: 'employer_delegate',
      establishmentId: A,
      source: 'platform',
      status: 'pending',
      contactHint: 'd***@makanna.test',
    });
    expect(JSON.stringify(res.body)).not.toContain('delegate.a@');
    expect(res.body.token).toBeUndefined();
    expect(sender.sent.at(-1)).toMatchObject({
      channel: 'email',
      to: 'delegate.a@makanna.test',
      role: 'employer_delegate',
    });
    const [stored] = await db.owner`SELECT * FROM core.invitations WHERE id = ${res.body.id}`;
    expect(JSON.stringify(stored)).not.toContain('delegate.a@');
    expect(stored!.token_hash).not.toBe(lastToken());
    const [ev] = await db.owner`SELECT actor_role, establishment_id, payload FROM audit.events
      WHERE action = 'invitation.created' AND entity_id = ${res.body.id}`;
    expect(ev).toMatchObject({ actor_role: 'platform_admin', establishment_id: A });
    expect(JSON.stringify(ev!.payload)).not.toContain('@');
  });

  it('refuses real-looking contacts while OD-21 is open', async () => {
    const res = await invite(await admin(), {
      role: 'reviewer',
      channel: 'email',
      contact: 'someone@gmail.com',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const sms = await invite(await admin(), {
      role: 'reviewer',
      channel: 'sms',
      contact: '0551234567',
    });
    expect(sms.status).toBe(400);
  });

  it('a delegate invites HR for their own establishment, and nothing beyond it', async () => {
    const ok = await invite(await delegateA(), {
      role: 'employer_hr',
      channel: 'sms',
      contact: '0500001001',
    });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ establishmentId: A, source: 'establishment' });
    for (const body of [
      { role: 'employer_hr', establishmentId: B, channel: 'sms', contact: '0500001002' },
      { role: 'employer_delegate', channel: 'sms', contact: '0500001003' },
      { role: 'reviewer', channel: 'sms', contact: '0500001004' },
      { role: 'platform_admin', channel: 'sms', contact: '0500001005' },
    ]) {
      const res = await invite(await delegateA(), body);
      expect(res.status, JSON.stringify(body)).toBe(403);
    }
  });

  it('an HR officer cannot invite (backend, not just hidden in the UI)', async () => {
    const res = await invite(await as(claims(randomUUID(), ['employer_hr'], A)), {
      role: 'employer_hr',
      channel: 'sms',
      contact: '0500001006',
    });
    expect(res.status).toBe(403);
  });

  it("lists only the caller's tenant; the admin sees all", async () => {
    await invite(await as(claims(DELEGATE_B, ['employer_delegate'], B)), {
      role: 'employer_hr',
      channel: 'sms',
      contact: '0500002001',
    });
    const a = await http()
      .get('/api/v1/invitations')
      .set('Authorization', await delegateA());
    expect(a.status).toBe(200);
    expect(a.body.length).toBeGreaterThan(0);
    expect(a.body.every((i: { establishmentId: string }) => i.establishmentId === A)).toBe(true);
    const all = await http()
      .get('/api/v1/invitations')
      .set('Authorization', await admin());
    expect(
      new Set(all.body.map((i: { establishmentId: string | null }) => i.establishmentId)),
    ).toContain(B);
  });

  it('previews an invitation before sign-in (SH-05) and hides unknown tokens', async () => {
    await invite(await admin(), {
      role: 'employer_hr',
      establishmentId: A,
      channel: 'email',
      contact: 'hr.preview@makanna.test',
    });
    const res = await http().get(`/api/v1/invitations/preview/${lastToken()}`).expect(200);
    expect(res.body).toMatchObject({
      role: 'employer_hr',
      state: 'pending',
      establishmentName: { ar: 'منشأة تجريبية' },
    });
    await http()
      .get(`/api/v1/invitations/preview/${'x'.repeat(43)}`)
      .expect(404);
  });

  it('accepting binds the role once, records it and syncs the identity provider; reuse is refused', async () => {
    await invite(await delegateA(), {
      role: 'employer_hr',
      channel: 'email',
      contact: 'hr.accept@makanna.test',
    });
    const token = lastToken();
    const newUser = randomUUID();
    expect(directory.ensured.at(-1)).toEqual({ channel: 'email' });
    directory.contacts.set(newUser, [contactHash('hr.accept@makanna.test')]);
    const res = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(newUser, [])))
      .send({ token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ role: 'employer_hr', establishmentId: A });
    const [binding] =
      await db.owner`SELECT role, establishment_id FROM core.role_bindings WHERE user_id = ${newUser}`;
    expect(binding).toMatchObject({ role: 'employer_hr', establishment_id: A });
    expect(directory.grants.at(-1)).toEqual({
      userId: newUser,
      role: 'employer_hr',
      establishmentId: A,
    });
    const [ev] =
      await db.owner`SELECT actor_id FROM audit.events WHERE action = 'invitation.accepted' AND actor_id = ${newUser}`;
    expect(ev).toBeDefined();
    const again = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(randomUUID(), [])))
      .send({ token });
    expect(again.status).toBe(410);
    expect(again.body.code).toBe('INVITATION_USED');
  });

  it('only the invited person can accept: a forwarded link is 404, audited, and leaves the invitation open', async () => {
    await invite(await delegateA(), {
      role: 'employer_hr',
      channel: 'sms',
      contact: '0500000777',
    });
    const token = lastToken();
    const stranger = randomUUID();
    directory.contacts.set(stranger, [contactHash('+966500000778')]);
    const refused = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(stranger, [])))
      .send({ token });
    expect(refused.status).toBe(404);
    const [ev] =
      await db.owner`SELECT payload FROM audit.events WHERE action = 'invitation.acceptance_refused' AND actor_id = ${stranger}`;
    expect(ev?.payload).toEqual({ reason: 'contact_mismatch' });
    const [binding] = await db.owner`SELECT 1 FROM core.role_bindings WHERE user_id = ${stranger}`;
    expect(binding).toBeUndefined();
    const owner = randomUUID();
    directory.contacts.set(owner, [contactHash('+966500000777')]);
    const ok = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(owner, [])))
      .send({ token });
    expect(ok.status).toBe(200);
  });

  it('refuses expired and revoked invitations; another tenant cannot revoke', async () => {
    const exp = await invite(await delegateA(), {
      role: 'employer_hr',
      channel: 'email',
      contact: 'hr.expired@makanna.test',
    });
    const expToken = lastToken();
    await db.owner`UPDATE core.invitations SET expires_at = now() - interval '1 minute' WHERE id = ${exp.body.id}`;
    const preview = await http().get(`/api/v1/invitations/preview/${expToken}`).expect(200);
    expect(preview.body.state).toBe('expired');
    const late = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(randomUUID(), [])))
      .send({ token: expToken });
    expect(late.body.code).toBe('INVITATION_EXPIRED');

    const rev = await invite(await delegateA(), {
      role: 'employer_hr',
      channel: 'email',
      contact: 'hr.revoked@makanna.test',
    });
    const revToken = lastToken();
    const otherTenant = await http()
      .post(`/api/v1/invitations/${rev.body.id}/revoke`)
      .set('Authorization', await as(claims(DELEGATE_B, ['employer_delegate'], B)));
    expect(otherTenant.status).toBe(404);
    await http()
      .post(`/api/v1/invitations/${rev.body.id}/revoke`)
      .set('Authorization', await delegateA())
      .expect(200);
    const after = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(randomUUID(), [])))
      .send({ token: revToken });
    expect(after.body.code).toBe('INVITATION_REVOKED');
    const [ev] =
      await db.owner`SELECT 1 FROM audit.events WHERE action = 'invitation.revoked' AND entity_id = ${rev.body.id}`;
    expect(ev).toBeDefined();
  });

  it('an invalid token is 404 on acceptance', async () => {
    const res = await http()
      .post('/api/v1/invitations/accept')
      .set('Authorization', await as(claims(randomUUID(), [])))
      .send({ token: 'y'.repeat(43) });
    expect(res.status).toBe(404);
  });

  it('token functions restore the caller context (no platform access leaks)', async () => {
    const role = await withContext(
      db.app,
      { userId: randomUUID(), role: 'invitee', establishmentId: null },
      async (tx) => {
        await tx`SELECT * FROM core.accept_invitation('nope', ${randomUUID()}, NULL)`;
        await tx`SELECT * FROM core.invitation_preview('nope')`;
        const [r] = await tx`SELECT current_setting('app.role', true) AS role`;
        return r!.role as string;
      },
    );
    expect(role).toBe('invitee');
  });

  it('with OD-21 set to platform only, establishments cannot invite seekers', async () => {
    const cfg = loadConfig({ ...process.env, INVITATION_SEEKER_SOURCES: 'platform' });
    const restricted = await buildApp(
      kit.verifier,
      db.app,
      [],
      [
        { token: INVITATION_SENDER, value: sender },
        { token: APP_CONFIG, value: cfg },
      ],
    );
    try {
      const res = await request(restricted.getHttpServer())
        .post('/api/v1/invitations')
        .set('Authorization', await delegateA())
        .send({ role: 'seeker', channel: 'sms', contact: '0500003001' });
      expect(res.status).toBe(403);
      const ok = await request(restricted.getHttpServer())
        .post('/api/v1/invitations')
        .set('Authorization', await admin())
        .send({ role: 'seeker', channel: 'sms', contact: '0500003002' });
      expect(ok.status).toBe(201);
    } finally {
      await restricted.close();
    }
  });
});
