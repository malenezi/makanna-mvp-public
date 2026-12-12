import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './support/app';
import { claims, tokenKit, type TokenKit } from './support/tokens';

/** T-11-01: API response headers and request rate limits (no database needed). */
describe('AppSec baseline (T-11-01)', () => {
  let app: INestApplication;
  let kit: TokenKit;
  beforeAll(async () => {
    process.env.RATE_LIMIT_TOKEN_PER_MINUTE = '3';
    process.env.RATE_LIMIT_DEFAULT_PER_MINUTE = '8';
    kit = await tokenKit();
    app = await buildApp(kit.verifier);
  });
  afterAll(async () => {
    delete process.env.RATE_LIMIT_TOKEN_PER_MINUTE;
    delete process.env.RATE_LIMIT_DEFAULT_PER_MINUTE;
    await app?.close();
  });
  const http = () => request(app.getHttpServer());

  it('sends security headers and never caches API responses', async () => {
    const res = await http().get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('limits guessing on the public invitation token endpoints, with Retry-After', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push(
        (await http().get(`/api/v1/invitations/preview/guess-${i}-xxxxxxxxxxxxxxxxxxxx`)).status,
      );
    }
    expect(statuses.slice(0, 3).every((s) => s !== 429)).toBe(true);
    const limited = await http().get('/api/v1/invitations/preview/guess-9-xxxxxxxxxxxxxxxxxxxx');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('refuses oversized JSON bodies', async () => {
    const res = await http()
      .post('/api/v1/invitations')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ pad: 'x'.repeat(200_000) }));
    expect(res.status).toBe(413);
  });
  it('applies a general limit to every API route, before authentication', async () => {
    const auth = `Bearer ${await kit.sign(claims('00000000-0000-4000-8000-0000000000aa', ['seeker']))}`;
    let last = 0;
    for (let i = 0; i < 9; i++)
      last = (await http().get('/api/v1/me').set('Authorization', auth)).status;
    expect(last).toBe(429);
  });
});
