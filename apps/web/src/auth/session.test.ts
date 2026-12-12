import { describe, expect, it } from 'vitest';
import {
  isIdle,
  maskIdentifier,
  readSession,
  seal,
  unseal,
  writeSession,
  type Session,
} from './session';

const SECRET = 'x'.repeat(40);
const jar = () => {
  const m = new Map<string, string>();
  return {
    m,
    get: (n: string) => (m.has(n) && m.get(n) !== '' ? { value: m.get(n)! } : undefined),
    set: (n: string, v: string) => void m.set(n, v),
  };
};
const session = (over: Partial<Session> = {}): Session => ({
  sub: '00000000-0000-4000-8000-000000000009',
  roles: ['seeker'],
  establishmentId: null,
  hint: '•••• 999',
  accessToken: 'a'.repeat(1400),
  accessExp: Date.now() + 300_000,
  refreshToken: 'r'.repeat(900),
  idle: 1800,
  last: Date.now(),
  ...over,
});

describe('session cookie (T-03-05)', () => {
  it('round-trips through encrypted, chunked cookies', async () => {
    const c = jar();
    await writeSession(c, session(), SECRET, false);
    expect([...c.m.values()].join('')).not.toContain('aaaa');
    expect((await readSession(c, SECRET))?.roles).toEqual(['seeker']);
  });

  it('rejects another key, tampering and expiry', async () => {
    const token = await seal({ a: 1 }, SECRET, 60);
    expect(await unseal(token, 'y'.repeat(40))).toBeNull();
    expect(await unseal(`${token.slice(0, -2)}AA`, SECRET)).toBeNull();
    expect(await unseal(await seal({ a: 1 }, SECRET, -10), SECRET)).toBeNull();
    expect(await unseal(token, undefined)).toBeNull();
  });

  it('clearing removes every chunk', async () => {
    const c = jar();
    await writeSession(c, session(), SECRET, false);
    await writeSession(c, null, SECRET, false);
    expect(await readSession(c, SECRET)).toBeNull();
  });

  it('idle after 30 minutes for users and 15 for administrators', () => {
    const now = Date.now();
    expect(isIdle(session({ last: now - 29 * 60_000 }), now)).toBe(false);
    expect(isIdle(session({ last: now - 31 * 60_000 }), now)).toBe(true);
    expect(isIdle(session({ idle: 900, last: now - 16 * 60_000 }), now)).toBe(true);
  });

  it('masks identifiers', () => {
    expect(maskIdentifier('+966500000999')).toBe('•••• 999');
    expect(maskIdentifier('hr@makanna.test')).toBe('h***@makanna.test');
  });
});
