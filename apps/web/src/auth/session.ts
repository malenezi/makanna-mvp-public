import { EncryptJWT, jwtDecrypt } from 'jose';

/**
 * Server-side session held in an encrypted, HttpOnly cookie (A256GCM, key derived from SESSION_SECRET).
 * Tokens never reach browser scripts. Works in the edge middleware and in route handlers.
 */
export interface Session {
  sub: string;
  roles: string[];
  establishmentId: string | null;
  /** Masked sign-in identifier for the account menu, e.g. «•••• 999». */
  hint: string;
  accessToken: string;
  accessExp: number;
  refreshToken: string;
  /** Idle timeout in seconds for this user (C1.3). */
  idle: number;
  /** Last activity, epoch milliseconds. */
  last: number;
}

export const SESSION_COOKIE = 'mk_session';
export const FLOW_COOKIE = 'mk_oidc';
const CHUNK = 3800;
const MAX_CHUNKS = 4;

async function key(secret: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`mk-session:${secret}`),
  );
  return new Uint8Array(digest);
}

export async function seal(value: object, secret: string, ttlSeconds: number): Promise<string> {
  return new EncryptJWT({ v: value })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .encrypt(await key(secret));
}

export async function unseal<T>(
  token: string | undefined,
  secret: string | undefined,
): Promise<T | null> {
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtDecrypt(token, await key(secret));
    return (payload.v as T) ?? null;
  } catch {
    return null;
  }
}

interface CookieReader {
  get(name: string): { value?: string } | undefined;
}
interface CookieWriter {
  set(
    name: string,
    value: string,
    options: { httpOnly: boolean; secure: boolean; sameSite: 'lax'; path: string; maxAge?: number },
  ): unknown;
}

export function readChunks(cookies: CookieReader, name = SESSION_COOKIE): string | undefined {
  let out = '';
  for (let i = 0; i < MAX_CHUNKS; i++) {
    // Chunks cleared in the middleware reach the render as empty or valueless cookies.
    const v = cookies.get(`${name}.${i}`)?.value;
    if (!v) break;
    out += v;
  }
  return out || undefined;
}

export function writeChunks(
  cookies: CookieWriter,
  value: string | null,
  secure: boolean,
  name = SESSION_COOKIE,
  maxAge?: number,
): void {
  const opts = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
  const parts = value ? (value.match(new RegExp(`.{1,${CHUNK}}`, 'g')) ?? []) : [];
  if (parts.length > MAX_CHUNKS) throw new Error('session too large');
  for (let i = 0; i < MAX_CHUNKS; i++) {
    if (i < parts.length)
      cookies.set(`${name}.${i}`, parts[i]!, { ...opts, ...(maxAge ? { maxAge } : {}) });
    else cookies.set(`${name}.${i}`, '', { ...opts, maxAge: 0 });
  }
}

export async function readSession(
  cookies: CookieReader,
  secret: string | undefined,
): Promise<Session | null> {
  return unseal<Session>(readChunks(cookies), secret);
}

/** Sessions live at most as long as the refresh token; the cookie itself is a browser-session cookie. */
export async function writeSession(
  cookies: CookieWriter,
  session: Session | null,
  secret: string,
  secure: boolean,
  ttlSeconds = 12 * 3600,
): Promise<void> {
  writeChunks(cookies, session ? await seal(session, secret, ttlSeconds) : null, secure);
}

export const isIdle = (s: Session, now = Date.now()) => now - s.last > s.idle * 1000;

/** «•••• 999» for phones, «a***@domain» for email; never the full identifier. */
export function maskIdentifier(id: string | undefined): string {
  if (!id) return '';
  if (id.includes('@')) {
    const [u = '', d = ''] = id.split('@');
    return `${u.slice(0, 1)}***@${d}`;
  }
  return `•••• ${id.slice(-3)}`;
}
