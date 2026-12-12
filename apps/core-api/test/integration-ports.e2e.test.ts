import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ESTABLISHMENT_REGISTRY_PORT,
  IDENTITY_VERIFICATION_PORT,
  type EstablishmentRegistryPort,
  type IdentityVerificationPort,
} from '../src/modules/integration-ports';
import {
  DevOutboxEmailAdapter,
  DevOutboxSmsAdapter,
} from '../src/modules/integration-ports/infrastructure/dev-adapters';
import { PortInvitationSender } from '../src/modules/identity-access/infrastructure/dev-adapters';
import { MemoryEmailAdapter, MemorySmsAdapter } from '../src/modules/integration-ports';
import { buildApp } from './support/app';
import { claims, tokenKit, type TokenKit } from './support/tokens';

describe('integration ports M14 (T-10-01, X1)', () => {
  let app: INestApplication;
  let kit: TokenKit;
  beforeAll(async () => {
    kit = await tokenKit();
    app = await buildApp(kit.verifier);
  });
  afterAll(async () => app?.close());

  it('the administrator sees each port and its adapter; future systems are not connected', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
      .set(
        'Authorization',
        `Bearer ${await kit.sign(claims('00000000-0000-4000-8000-0000000000a1', ['platform_admin']))}`,
      );
    expect(res.status).toBe(200);
    const byPort = Object.fromEntries(
      res.body.ports.map((p: { port: string; status: string }) => [p.port, p.status]),
    );
    expect(byPort).toEqual({
      sms: 'development',
      email: 'development',
      'object-storage': 'development',
      'analytics-export': 'not_connected',
      'identity-verification': 'not_connected',
      'establishment-registry': 'not_connected',
      'qualification-verification': 'not_connected',
      'job-exchange': 'not_connected',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/https?:\/\//);
  });

  it('other roles may not see integration status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
      .set(
        'Authorization',
        `Bearer ${await kit.sign(claims('00000000-0000-4000-8000-0000000000a2', ['reviewer']))}`,
      );
    expect(res.status).toBe(403);
  });

  it('stub ports fail with a stable error instead of reaching any external system', async () => {
    const idv = app.get<IdentityVerificationPort>(IDENTITY_VERIFICATION_PORT);
    await expect(idv.verify({ subjectRef: 'x' })).rejects.toMatchObject({
      code: 'INTEGRATION_NOT_CONNECTED',
    });
    const reg = app.get<EstablishmentRegistryPort>(ESTABLISHMENT_REGISTRY_PORT);
    await expect(reg.lookup({ registryNumber: '1' })).rejects.toMatchObject({
      code: 'INTEGRATION_NOT_CONNECTED',
    });
  });

  it('development messaging adapters write locally and refuse real contacts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mk-outbox-'));
    const sms = new DevOutboxSmsAdapter(dir);
    const email = new DevOutboxEmailAdapter(dir);
    await sms.send({ to: '+966500000123', text: 'x', purpose: 'invitation' });
    await email.send({ to: 'a@makanna.test', subject: 's', text: 'x', purpose: 'invitation' });
    await expect(
      sms.send({ to: '+966551234567', text: 'x', purpose: 'invitation' }),
    ).rejects.toThrow(/synthetic/);
    await expect(
      email.send({ to: 'a@gmail.com', subject: 's', text: 'x', purpose: 'invitation' }),
    ).rejects.toThrow(/synthetic/);
    const files = readdirSync(dir);
    expect(files).toHaveLength(2);
    expect(JSON.parse(readFileSync(join(dir, files[0]!), 'utf8')).synthetic).toBe(true);
  });

  it('invitations go out through the ports: Arabic SMS with the link last; bilingual email', async () => {
    const sms = new MemorySmsAdapter();
    const email = new MemoryEmailAdapter();
    const sender = new PortInvitationSender(sms, email);
    const expiresAt = new Date('2026-12-14T09:00:00Z');
    await sender.send({
      channel: 'sms',
      to: '+966500000123',
      link: 'http://localhost:3000/ar/invitation/t',
      role: 'seeker',
      expiresAt,
    });
    expect(sms.sent[0]!.text).toMatch(
      /^مكنا: وصلتك دعوة للانضمام\. افتح الرابط قبل 14 ديسمبر 2026:\nhttp:\/\/localhost:3000\/ar\/invitation\/t$/,
    );
    expect(sms.sent[0]!.purpose).toBe('invitation');
    await sender.send({
      channel: 'email',
      to: 'hr@makanna.test',
      link: 'http://x/ar/invitation/t',
      role: 'employer_hr',
      expiresAt,
    });
    expect(email.sent[0]!.text).toContain('«مسؤول الموارد البشرية»');
    expect(email.sent[0]!.text).toContain('as HR officer');
    expect(email.sent[0]!.text).toContain('ولا تمثّل جهة حكومية');
  });
});
