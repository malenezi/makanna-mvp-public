/**
 * Test support for the increment-1 journeys: a sink that receives sign-in codes from Keycloak, synthetic
 * accounts created through the Keycloak admin API, and a scripted administrator sign-in (SMS code + TOTP)
 * that returns an access token for the core API. Synthetic data only.
 */
import http from 'node:http';
import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const KC = process.env.KC_URL ?? 'http://localhost:8080';
export const REALM = `${KC}/realms/makanna`;
export const CORE_API = process.env.CORE_API_URL ?? 'http://localhost:3001';
export const OUTBOX = process.env.DEV_OUTBOX_DIR ?? '/tmp/dev-outbox';
export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://ci@localhost:5432/makanna';
const ADMIN_PASSWORD = process.env.KC_ADMIN_PASSWORD;

export const run = Date.now().toString().slice(-4, -1);
export const phone = (n: number) => `+96650000${run}${n}`;

// ---------- code sink ----------
const codes: Array<{ to: string; code: string; at: number }> = [];
let sink: http.Server | undefined;
export async function startSink(port = Number(process.env.SINK_PORT ?? 8099)) {
  sink = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      codes.push({ ...JSON.parse(b), at: Date.now() });
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => sink!.listen(port, '0.0.0.0', () => r()));
}
export const stopSink = () => sink?.close();
export async function codeFor(to: string, after: number): Promise<string> {
  for (let i = 0; i < 80; i++) {
    const c = codes.filter((x) => x.to === to && x.at >= after).at(-1);
    if (c) return c.code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('no code received');
}

// ---------- Keycloak admin ----------
async function masterToken(): Promise<string> {
  if (!ADMIN_PASSWORD) throw new Error('KC_ADMIN_PASSWORD is required');
  const res = await fetch(`${KC}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: process.env.KC_ADMIN_USER ?? 'admin',
      password: ADMIN_PASSWORD,
    }),
  });
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function createKcUser(
  user: Record<string, unknown>,
  roles: string[],
): Promise<string> {
  const t = await masterToken();
  const h = { authorization: `Bearer ${t}`, 'content-type': 'application/json' };
  const res = await fetch(`${KC}/admin/realms/makanna/users`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ enabled: true, ...user }),
  });
  if (res.status !== 201) throw new Error(`create user: ${res.status} ${await res.text()}`);
  const id = res.headers.get('location')!.split('/').pop()!;
  if (roles.length) {
    const all = (await (
      await fetch(`${KC}/admin/realms/makanna/roles`, { headers: h })
    ).json()) as Array<{
      name: string;
    }>;
    await fetch(`${KC}/admin/realms/makanna/users/${id}/role-mappings/realm`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify(all.filter((r) => roles.includes(r.name))),
    });
  }
  return id;
}

export async function kcUserByUsername(username: string) {
  const t = await masterToken();
  const res = await fetch(
    `${KC}/admin/realms/makanna/users?username=${encodeURIComponent(username)}&exact=true`,
    { headers: { authorization: `Bearer ${t}` } },
  );
  return ((await res.json()) as Array<{ id: string; username: string }>)[0];
}

// ---------- scripted administrator sign-in ----------
class Jar {
  cookies = new Map<string, string>();
  store(res: Response) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair = ''] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}
const decode = (s: string) => s.replace(/&amp;/g, '&');
function formAction(html: string, id: string): string {
  const m = new RegExp(`<form[^>]*id="${id}"[^>]*action="([^"]+)"`).exec(html);
  if (!m) throw new Error(`form ${id} not found`);
  return decode(m[1]!);
}
async function go(jar: Jar, url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    redirect: 'manual',
    headers: { ...((init.headers as Record<string, string>) ?? {}), cookie: jar.header() },
  });
  jar.store(res);
  return res;
}
const post = (jar: Jar, url: string, fields: Record<string, string>) =>
  go(jar, url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  });

export function totp(secret: string, t = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / 30)));
  const h = createHmac('sha1', Buffer.from(secret, 'utf8')).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  const n = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 1_000_000).padStart(6, '0');
}

export const ADMIN = { username: phone(9), secret: randomBytes(10).toString('hex') };

/** Creates a synthetic platform administrator with TOTP and signs in through the real flow. */
export async function adminAccessToken(): Promise<string> {
  const { username, secret } = ADMIN;
  if (!(await kcUserByUsername(username))) {
    await createKcUser(
      {
        username,
        credentials: [
          {
            type: 'otp',
            userLabel: 'synthetic',
            secretData: JSON.stringify({ value: secret }),
            credentialData: JSON.stringify({
              subType: 'totp',
              digits: 6,
              counter: 0,
              period: 30,
              algorithm: 'HmacSHA1',
            }),
          },
        ],
      },
      ['platform_admin'],
    );
  }
  const jar = new Jar();
  const verifier = randomBytes(32).toString('base64url');
  const redirect = 'http://localhost:3000/api/auth/callback';
  const q = new URLSearchParams({
    client_id: 'makanna-web',
    response_type: 'code',
    scope: 'openid',
    redirect_uri: redirect,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'x',
  });
  let html = await (await go(jar, `${REALM}/protocol/openid-connect/auth?${q}`)).text();
  const t0 = Date.now();
  html = await (
    await post(jar, formAction(html, 'kc-otp-identify'), { step: 'identify', identifier: username })
  ).text();
  const code = await codeFor(username, t0);
  html = await (await post(jar, formAction(html, 'kc-otp-code'), { step: 'verify', code })).text();
  let done = await post(jar, formAction(html, 'kc-otp-login-form'), { otp: totp(secret) });
  if (!done.headers.get('location')) {
    // Keycloak refuses a TOTP code used before (another journey file may have used this window).
    await new Promise((r) => setTimeout(r, 30_000 - (Date.now() % 30_000) + 500));
    html = await done.text();
    done = await post(jar, formAction(html, 'kc-otp-login-form'), { otp: totp(secret) });
  }
  const authCode = new URL(done.headers.get('location')!).searchParams.get('code')!;
  const tok = await fetch(`${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: 'makanna-web',
      code: authCode,
      redirect_uri: redirect,
      code_verifier: verifier,
    }),
  });
  return ((await tok.json()) as { access_token: string }).access_token;
}

// ---------- platform ----------
export async function invite(adminToken: string, body: Record<string, unknown>): Promise<string> {
  const before = Date.now();
  const res = await fetch(`${CORE_API}/api/v1/invitations`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${adminToken}`,
      'content-type': 'application/json',
      'idempotency-key': `journey-${randomBytes(8).toString('hex')}`,
    },
    body: JSON.stringify(body),
  });
  if (res.status !== 201 && res.status !== 200)
    throw new Error(`invite: ${res.status} ${await res.text()}`);
  // The development sender writes each message to the outbox folder; take the newest one.
  for (let i = 0; i < 30; i++) {
    const files = readdirSync(OUTBOX)
      .map((f) => join(OUTBOX, f))
      .filter((f) => statSync(f).mtimeMs >= before - 5);
    const newest = files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
    if (newest) {
      // The development messaging adapters (M14) store the message text; the link is its last URL.
      const { text } = JSON.parse(readFileSync(newest, 'utf8')) as { text: string };
      const link = text.match(/https?:\/\/\S+\/invitation\/[A-Za-z0-9_-]+/g)?.at(-1);
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('no invitation delivered');
}

/** A platform-administrator call to the core API (activation is API-only until the MS-6 screens). */
export async function adminApi<T = unknown>(
  adminToken: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${CORE_API}/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${adminToken}`,
      'content-type': 'application/json',
      'idempotency-key': `journey-${randomBytes(8).toString('hex')}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** Synthetic establishment fixture (registration arrives with T-04-05). */
export function seedEstablishment(id: string, nameAr: string, nameEn: string): void {
  sql(
    `INSERT INTO core.establishments (id, name_ar, name_en, status, synthetic) VALUES ('${id}', '${nameAr}', '${nameEn}', 'active', true) ON CONFLICT (id) DO NOTHING`,
  );
}

export function sql(query: string): string {
  return execFileSync('psql', [DATABASE_URL, '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], {
    encoding: 'utf8',
  }).trim();
}

// ---------- browser helpers ----------
export async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
  ).toEqual([]);
}

/** Keycloak SH-02/SH-03 with the MAKANNA theme: identifier, then the code that reached the sink. */
export async function signInOnKeycloak(page: Page, identifier: string, to = identifier) {
  await page.waitForURL(/\/realms\/makanna\//);
  const t0 = Date.now();
  await page.locator('#identifier').fill(identifier);
  await page.locator('#kc-otp-send').click();
  await page.locator('#code').fill(await codeFor(to, t0));
  await page.locator('#kc-otp-verify').click();
}
