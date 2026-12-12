// T-03-01…T-03-03 end-to-end against a real Keycloak with the MAKANNA realm, theme and OTP extension.
// Synthetic accounts only. Keycloak must post codes to this test's sink (MAKANNA_OTP_SENDER=http,
// MAKANNA_OTP_HTTP_URL=http://<host>:<SINK_PORT>/codes). Run: node --test infra/keycloak/e2e/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash, createHmac, randomBytes } from 'node:crypto';

const KC = process.env.KC_URL ?? 'http://localhost:8080';
const REALM = `${KC}/realms/makanna`;
const ADMIN_USER = process.env.KC_ADMIN_USER ?? 'admin';
const ADMIN_PASSWORD = process.env.KC_ADMIN_PASSWORD;
const CORE_API = process.env.CORE_API_URL;
let seekerToken;
const SINK_PORT = Number(process.env.SINK_PORT ?? 8099);
const REDIRECT = 'http://localhost:3000/auth/callback';
const run = Date.now().toString().slice(-3);
const SEEKER = `+96650000${run}1`;
const ADMIN = `+96650000${run}2`;
const LOCKED = `+96650000${run}3`;
const NEW_ADMIN = `+96650000${run}5`;
const EMPLOYER_EMAIL = `employer${run}@makanna.test`;
const TOTP_SECRET = randomBytes(10).toString('hex');
const EST = '00000000-0000-4000-8000-0000000000e1';

const codes = [];
let sink;

// ---------- helpers ----------
class Jar {
  cookies = new Map();
  store(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function go(jar, url, init = {}) {
  const res = await fetch(url, {
    ...init,
    redirect: 'manual',
    headers: { ...(init.headers ?? {}), cookie: jar.header() },
  });
  jar.store(res);
  return res;
}

const decode = (s) => s.replace(/&amp;/g, '&');
function formAction(html, id) {
  const re = id
    ? new RegExp(`<form[^>]*id="${id}"[^>]*action="([^"]+)"`)
    : /<form[^>]*action="([^"]+)"/;
  const m = re.exec(html) ?? /action="([^"]+)"/.exec(html);
  assert.ok(m, 'form action not found');
  return decode(m[1]);
}
const post = (jar, url, fields) =>
  go(jar, url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });

function totp(secret, t = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / 30)));
  const h = createHmac('sha1', Buffer.from(secret, 'utf8')).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

async function adminToken() {
  const res = await fetch(`${KC}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: ADMIN_USER,
      password: ADMIN_PASSWORD,
    }),
  });
  assert.equal(res.status, 200, 'admin token');
  return (await res.json()).access_token;
}

async function createUser(token, user, roles) {
  const res = await fetch(`${KC}/admin/realms/makanna/users`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true, ...user }),
  });
  assert.equal(res.status, 201, `create ${user.username}: ${await res.text()}`);
  const id = res.headers.get('location').split('/').pop();
  const all = await (
    await fetch(`${KC}/admin/realms/makanna/roles`, {
      headers: { authorization: `Bearer ${token}` },
    })
  ).json();
  const wanted = all.filter((r) => roles.includes(r.name));
  await fetch(`${KC}/admin/realms/makanna/users/${id}/role-mappings/realm`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(wanted),
  });
  return id;
}

async function start(locale = 'ar') {
  const jar = new Jar();
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const q = new URLSearchParams({
    client_id: 'makanna-web',
    response_type: 'code',
    scope: 'openid',
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: randomBytes(8).toString('hex'),
    ui_locales: locale,
  });
  const res = await go(jar, `${REALM}/protocol/openid-connect/auth?${q}`);
  return { jar, verifier, html: await res.text() };
}

async function waitForCode(to, after) {
  for (let i = 0; i < 50; i++) {
    const c = codes.filter((x) => x.to === to && x.at > after).at(-1);
    if (c) return c.code;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function identify(s, identifier) {
  const t = Date.now();
  const res = await post(s.jar, formAction(s.html, 'kc-otp-identify'), {
    step: 'identify',
    identifier,
  });
  s.html = await res.text();
  return t;
}

async function submitCode(s, code) {
  const res = await post(s.jar, formAction(s.html, 'kc-otp-code'), { step: 'verify', code });
  if (res.status === 302) return { location: res.headers.get('location') };
  s.html = await res.text();
  return { status: res.status, html: s.html };
}

async function exchange(s, location) {
  const code = new URL(location).searchParams.get('code');
  const res = await fetch(`${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: 'makanna-web',
      code,
      redirect_uri: REDIRECT,
      code_verifier: s.verifier,
    }),
  });
  assert.equal(res.status, 200, 'token exchange');
  const body = await res.json();
  s.accessToken = body.access_token;
  return JSON.parse(Buffer.from(body.access_token.split('.')[1], 'base64url').toString());
}

// ---------- setup ----------
before(async () => {
  assert.ok(ADMIN_PASSWORD, 'KC_ADMIN_PASSWORD is required');
  sink = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      codes.push({ ...JSON.parse(b), at: Date.now() });
      res.writeHead(204).end();
    });
  });
  await new Promise((r) => sink.listen(SINK_PORT, '0.0.0.0', r));
  const t = await adminToken();
  await createUser(t, { username: SEEKER, attributes: { locale: ['ar'] } }, ['seeker']);
  await createUser(t, { username: LOCKED }, ['seeker']);
  await createUser(
    t,
    {
      username: `+96650000${run}4`,
      email: EMPLOYER_EMAIL,
      emailVerified: true,
      attributes: { establishment_id: [EST] },
    },
    ['employer_hr'],
  );
  await createUser(
    t,
    {
      username: ADMIN,
      credentials: [
        {
          type: 'otp',
          userLabel: 'synthetic',
          secretData: JSON.stringify({ value: TOTP_SECRET }),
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
  await createUser(t, { username: NEW_ADMIN }, ['platform_admin']);
});

after(() => sink?.close());

// ---------- tests ----------
test('the sign-in page is Arabic, right-to-left, with an LTR identifier field (T-03-04)', async () => {
  const s = await start('ar');
  assert.match(s.html, /<html[^>]*lang="ar"[^>]*dir="rtl"/);
  assert.match(s.html, /رقم الجوال أو البريد الإلكتروني/);
  assert.match(s.html, /إرسال الرمز/);
  assert.match(s.html, /id="identifier"[^>]*dir="ltr"/);
  assert.doesNotMatch(s.html, /register|تسجيل حساب جديد/i, 'no open registration');
  const en = await start('en');
  assert.match(en.html, /<html[^>]*lang="en"[^>]*dir="ltr"/);
});

test('a seeker signs in with an SMS code and gets a token for the core API (C1.1)', async () => {
  const s = await start();
  const t0 = await identify(s, SEEKER.replace('+966', '0'));
  assert.match(s.html, /رمز التحقق/);
  assert.match(s.html, /autocomplete="one-time-code"/);
  const code = await waitForCode(SEEKER, t0 - 1);
  assert.match(code, /^\d{6}$/);
  const r = await submitCode(s, code);
  assert.ok(r.location?.startsWith(REDIRECT), 'redirected with an authorization code');
  const claims = await exchange(s, r.location);
  assert.deepEqual(claims.aud, claims.aud.includes ? claims.aud : [claims.aud]);
  assert.ok([].concat(claims.aud).includes('makanna-api'));
  assert.ok(claims.realm_access.roles.includes('seeker'));
  assert.match(claims.sub, /^[0-9a-f-]{36}$/);
  seekerToken = s.accessToken;
});

test(
  'the core API accepts the Keycloak token and denies what the role does not allow',
  { skip: !CORE_API ? 'CORE_API_URL not set' : false },
  async () => {
    assert.ok(seekerToken, 'seeker token from the previous test');
    const auth = { authorization: `Bearer ${seekerToken}` };
    const me = await fetch(`${CORE_API}/api/v1/me`, { headers: auth });
    assert.equal(me.status, 200);
    const body = await me.json();
    assert.deepEqual(body.roles, ['seeker']);
    assert.equal((await fetch(`${CORE_API}/api/v1/invitations`, { headers: auth })).status, 403);
    assert.equal(
      (
        await fetch(`${CORE_API}/api/v1/me`, {
          headers: { authorization: `Bearer ${seekerToken}x` },
        })
      ).status,
      401,
    );
  },
);

test('a wrong code reports the attempts left; resending within 60 s is refused', async () => {
  const s = await start();
  const t0 = await identify(s, SEEKER);
  const code = await waitForCode(SEEKER, t0 - 1);
  const wrong = code === '000000' ? '111111' : '000000';
  const r = await submitCode(s, wrong);
  assert.match(r.html, /المحاولات المتبقية: 4/);
  const resend = await post(s.jar, formAction(s.html, null).replace(/&amp;/g, '&'), {
    step: 'resend',
  });
  const html = await resend.text();
  assert.match(html, /يُتاح طلب رمز جديد بعد مرور دقيقة/);
});

test('five wrong codes lock the account; a new session does not reset the lock (C1.1)', async () => {
  const s = await start();
  const t0 = await identify(s, LOCKED);
  const code = await waitForCode(LOCKED, t0 - 1);
  const wrong = code === '000000' ? '111111' : '000000';
  let last;
  for (let i = 0; i < 5; i++) last = await submitCode(s, wrong);
  assert.match(last.html, /أُوقفت المحاولات مؤقتًا/);
  const s2 = await start();
  const t1 = await identify(s2, LOCKED);
  assert.match(s2.html, /أُوقفت المحاولات مؤقتًا/);
  assert.equal(await waitForCode(LOCKED, t1), null, 'no code is sent while locked');
});

test('unknown numbers get the same screen and no code (no account enumeration, no registration)', async () => {
  const s = await start();
  const unknown = `+96650000${run}9`;
  const t0 = await identify(s, unknown);
  assert.match(s.html, /رمز التحقق/);
  assert.equal(await waitForCode(unknown, t0 - 1), null);
  const r = await submitCode(s, '123456');
  assert.ok(!r.location, 'no session for an unknown account');
});

test('email fallback: an employer signs in with a code sent by email (C1.2)', async () => {
  const s = await start();
  const t0 = await identify(s, EMPLOYER_EMAIL);
  const code = await waitForCode(EMPLOYER_EMAIL, t0 - 1);
  assert.match(code, /^\d{6}$/);
  const r = await submitCode(s, code);
  const claims = await exchange(s, r.location);
  assert.ok(claims.realm_access.roles.includes('employer_hr'));
  assert.equal(claims.establishment_id, EST);
});

test('an administrator cannot get a token without TOTP (C1.6)', async () => {
  const s = await start();
  const t0 = await identify(s, ADMIN);
  const code = await waitForCode(ADMIN, t0 - 1);
  const afterCode = await submitCode(s, code);
  assert.ok(!afterCode.location, 'the SMS code alone does not complete sign-in');
  assert.match(afterCode.html, /name="otp"/);
  const bad = await post(s.jar, formAction(afterCode.html, 'kc-otp-login-form'), {
    otp: '000000' === totp(TOTP_SECRET) ? '111111' : '000000',
  });
  assert.notEqual(bad.status, 302);
  const html = await bad.text();
  const ok = await post(s.jar, formAction(html, 'kc-otp-login-form'), { otp: totp(TOTP_SECRET) });
  assert.equal(ok.status, 302);
  const claims = await exchange(s, ok.headers.get('location'));
  assert.ok(claims.realm_access.roles.includes('platform_admin'));
});

test('a new administrator must enrol TOTP before the first token (C1.6)', async () => {
  const s = await start();
  const t0 = await identify(s, NEW_ADMIN);
  const code = await waitForCode(NEW_ADMIN, t0 - 1);
  const afterCode = await submitCode(s, code);
  assert.ok(!afterCode.location?.startsWith(REDIRECT), 'no authorization code before enrolment');
  if (afterCode.location) afterCode.html = await (await go(s.jar, afterCode.location)).text();
  assert.match(afterCode.html, /id="kc-totp-settings-form"/);
  const secret = decode(afterCode.html.match(/name="totpSecret" value="([^"]+)"/)[1]);
  const action = formAction(afterCode.html, 'kc-totp-settings-form');
  const bad = await post(s.jar, action, {
    totp: '000000' === totp(secret) ? '111111' : '000000',
    totpSecret: secret,
    userLabel: 'synthetic',
  });
  assert.notEqual(bad.status, 302, 'a wrong code does not enrol');
  const html = await bad.text();
  const ok = await post(s.jar, formAction(html, 'kc-totp-settings-form'), {
    totp: totp(secret),
    totpSecret: secret,
    userLabel: 'synthetic',
  });
  assert.equal(ok.status, 302);
  const claims = await exchange(s, ok.headers.get('location'));
  assert.ok(claims.realm_access.roles.includes('platform_admin'));
});

test('session policy: 30 min idle for the web, 15 min for the administration client, rotation and lockout (C1.3)', async () => {
  const t = await adminToken();
  const h = { authorization: `Bearer ${t}` };
  const realm = await (await fetch(`${KC}/admin/realms/makanna`, { headers: h })).json();
  assert.equal(realm.ssoSessionIdleTimeout, 1800);
  assert.equal(realm.revokeRefreshToken, true);
  assert.equal(realm.bruteForceProtected, true);
  assert.equal(realm.registrationAllowed, false);
  const [admin] = await (
    await fetch(`${KC}/admin/realms/makanna/clients?clientId=makanna-admin`, { headers: h })
  ).json();
  assert.equal(admin.attributes['client.session.idle.timeout'], '900');
  assert.equal(admin.directAccessGrantsEnabled, false);
  assert.equal(admin.attributes['pkce.code.challenge.method'], 'S256');
});

test('password grants are not offered', async () => {
  const res = await fetch(`${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'makanna-web',
      username: SEEKER,
      password: 'x',
    }),
  });
  assert.notEqual(res.status, 200);
});
