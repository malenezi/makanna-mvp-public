import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './support/app';
import { claims, tokenKit, type TokenKit } from './support/tokens';

@Controller('unguarded')
class UndeclaredController {
  @Get()
  get() {
    return { leaked: true };
  }
}

const SEEKER = '00000000-0000-4000-8000-000000000051';
const ADMIN = '00000000-0000-4000-8000-0000000000a1';
const SOME_EST = '00000000-0000-4000-8000-0000000000e1';

describe('backend authorization guard (T-03-06)', () => {
  let app: INestApplication;
  let kit: TokenKit;
  beforeAll(async () => {
    kit = await tokenKit();
    app = await buildApp(kit.verifier, undefined, [UndeclaredController]);
  });
  afterAll(async () => app?.close());

  const get = (path: string, token?: string) => {
    const r = request(app.getHttpServer()).get(path);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };

  it('health probes are public', async () => {
    await get('/health/live').expect(200);
  });

  it('401 AUTH_REQUIRED without a token', async () => {
    const res = await get('/api/v1/me').expect(401);
    expect(res.body).toMatchObject({ status: 401, code: 'AUTH_REQUIRED' });
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('401 for a token signed with another key', async () => {
    await get('/api/v1/me', await kit.signWithOtherKey(claims(SEEKER, ['seeker']))).expect(401);
  });

  it('401 for an expired token', async () => {
    await get(
      '/api/v1/me',
      await kit.sign(claims(SEEKER, ['seeker']), { expiresIn: '-1m' }),
    ).expect(401);
  });

  it('401 for another audience or issuer', async () => {
    await get(
      '/api/v1/me',
      await kit.sign(claims(SEEKER, ['seeker']), { audience: 'other' }),
    ).expect(401);
    await get(
      '/api/v1/me',
      await kit.sign(claims(SEEKER, ['seeker']), { issuer: 'https://evil.invalid' }),
    ).expect(401);
  });

  it('401 for a malformed establishment claim', async () => {
    await get(
      '/api/v1/me',
      await kit.sign({ ...claims(SEEKER, ['employer_hr']), establishment_id: "x' OR 1=1" }),
    ).expect(401);
  });

  it('returns the caller from the token only', async () => {
    const res = await get(
      '/api/v1/me',
      await kit.sign(claims(SEEKER, ['seeker', 'unknown_role'])),
    ).expect(200);
    expect(res.body).toEqual({ userId: SEEKER, roles: ['seeker'], establishmentId: null });
  });

  it('403 FORBIDDEN when the role may not use the operation', async () => {
    const res = await get(
      `/api/v1/establishments/${SOME_EST}`,
      await kit.sign(claims(SEEKER, ['seeker'])),
    ).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('403 for a token whose roles are all unknown', async () => {
    await get('/api/v1/me', await kit.sign(claims(ADMIN, ['superuser']))).expect(403);
  });

  it('denies by default an operation that declares no permission', async () => {
    const res = await get(
      '/api/v1/unguarded',
      await kit.sign(claims(ADMIN, ['platform_admin'])),
    ).expect(403);
    expect(res.body.leaked).toBeUndefined();
  });
});
