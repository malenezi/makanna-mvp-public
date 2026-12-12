import { describe, expect, it } from 'vitest';
import { KeycloakIdentityDirectory } from '../src/modules/identity-access/infrastructure/keycloak-directory';
import { contactHash } from '../src/modules/identity-access/domain/contact';

/** A fake Keycloak admin API recording calls; enough to check the adapter's requests. */
function fakeKeycloak(users: Array<Record<string, unknown>> = []) {
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  const fetchFn = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: u.pathname + u.search, body });
    const json = (status: number, v: unknown) => new Response(JSON.stringify(v), { status });
    if (u.pathname.endsWith('/token')) return json(200, { access_token: 'svc', expires_in: 300 });
    if (u.pathname.endsWith('/users') && method === 'GET') {
      const q = u.searchParams;
      return json(
        200,
        users.filter(
          (x) => x.username === q.get('username') || (q.get('email') && x.email === q.get('email')),
        ),
      );
    }
    if (u.pathname.endsWith('/users') && method === 'POST')
      return new Response(null, { status: 201 });
    if (u.pathname.includes('/roles/'))
      return json(200, { id: 'r1', name: u.pathname.split('/').pop() });
    if (/\/users\/[^/]+$/.test(u.pathname) && method === 'GET') {
      const id = u.pathname.split('/').pop();
      const found = users.find((x) => x.id === id);
      return found ? json(200, found) : new Response(null, { status: 404 });
    }
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
  const dir = new KeycloakIdentityDirectory(
    { baseUrl: 'http://kc', realm: 'makanna', clientId: 'makanna-core', clientSecret: 's' },
    fetchFn,
  );
  return { dir, calls };
}

describe('Keycloak identity directory (ADR-004)', () => {
  it('creates a role-less account for a new invitee and leaves existing accounts alone', async () => {
    const { dir, calls } = fakeKeycloak([{ id: 'u1', username: '+966500000111' }]);
    await dir.ensureUser('sms', '+966500000111');
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/users'))).toBe(false);
    await dir.ensureUser('email', 'new@makanna.test');
    const created = calls.find((c) => c.method === 'POST' && c.path.endsWith('/users'));
    expect(created?.body).toEqual({
      username: 'new@makanna.test',
      email: 'new@makanna.test',
      emailVerified: true,
      enabled: true,
    });
    expect(calls.filter((c) => c.path.includes('role-mappings'))).toEqual([]);
  });

  it('reports the hashes of the verified phone and email only', async () => {
    const { dir } = fakeKeycloak([
      { id: 'u1', username: '+966500000111', email: 'a@makanna.test', emailVerified: true },
      { id: 'u2', username: '+966500000222', email: 'b@makanna.test', emailVerified: false },
    ]);
    expect(await dir.contactHashesOf('u1')).toEqual([
      contactHash('+966500000111'),
      contactHash('a@makanna.test'),
    ]);
    expect(await dir.contactHashesOf('u2')).toEqual([contactHash('+966500000222')]);
    expect(await dir.contactHashesOf('missing')).toEqual([]);
  });

  it('grants the realm role and sets the establishment for employer roles', async () => {
    const { dir, calls } = fakeKeycloak([
      { id: 'u1', username: 'x', attributes: { locale: ['ar'] } },
    ]);
    await dir.grantRole('u1', 'employer_hr', '00000000-0000-4000-8000-000000000001');
    expect(calls.find((c) => c.path.endsWith('/role-mappings/realm'))?.body).toEqual([
      { id: 'r1', name: 'employer_hr' },
    ]);
    const put = calls.find((c) => c.method === 'PUT');
    expect((put?.body as { attributes: unknown }).attributes).toEqual({
      locale: ['ar'],
      establishment_id: ['00000000-0000-4000-8000-000000000001'],
    });
    const before = calls.length;
    await dir.grantRole('u1', 'seeker', null);
    expect(calls.slice(before).some((c) => c.method === 'PUT')).toBe(false);
    // One service token, reused.
    expect(calls.filter((c) => c.path.endsWith('/token')).length).toBe(1);
  });
});
