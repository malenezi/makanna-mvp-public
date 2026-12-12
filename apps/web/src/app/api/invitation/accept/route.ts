import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '../../../../auth/config';
import { localeOf, redirectTo, sameOrigin } from '../../../../auth/http';
import { refresh } from '../../../../auth/oidc';
import { isAdmin, landingFor } from '../../../../auth/roles';
import { isIdle, readSession, writeSession } from '../../../../auth/session';

export const dynamic = 'force-dynamic';

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

async function idempotencyKey(token: string, sub: string): Promise<string> {
  const d = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`accept:${sub}:${token}`),
  );
  return `accept-${Array.from(new Uint8Array(d).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * SH-05 «قبول الدعوة»: the core API binds the role (only for the invited person) and grants it in
 * Keycloak; the session is refreshed so the new role applies at once, then the user lands in it.
 */
export async function POST(req: NextRequest) {
  const cfg = authConfig();
  if (!sameOrigin(req, cfg) || !cfg.secret) return new NextResponse(null, { status: 403 });
  const form = await req.formData();
  const locale = localeOf(form.get('locale')?.toString());
  const token = form.get('token')?.toString() ?? '';
  if (!TOKEN.test(token)) return redirectTo(cfg, `/${locale}/invitation/invalid`);
  const page = `/${locale}/invitation/${token}`;
  const s = await readSession(req.cookies, cfg.secret);
  if (!s || isIdle(s)) {
    return redirectTo(cfg, `/api/auth/sign-in?locale=${locale}&next=${encodeURIComponent(page)}`);
  }
  const res = await fetch(`${cfg.coreApiUrl}/api/v1/invitations/accept`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${s.accessToken}`,
      'content-type': 'application/json',
      'idempotency-key': await idempotencyKey(token, s.sub),
    },
    body: JSON.stringify({ token }),
    cache: 'no-store',
  }).catch(() => null);
  if (!res) return redirectTo(cfg, `${page}?outcome=error`);
  if (res.status !== 200) {
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    const outcome =
      res.status === 404
        ? 'invalid'
        : body.code === 'INVITATION_EXPIRED'
          ? 'expired'
          : body.code === 'INVITATION_USED'
            ? 'used'
            : body.code === 'INVITATION_REVOKED'
              ? 'revoked'
              : 'error';
    return redirectTo(cfg, `${page}?outcome=${outcome}`);
  }
  const fresh = (await refresh(cfg, s)) ?? s;
  const landing = landingFor(fresh);
  const out = redirectTo(
    cfg,
    landing
      ? `/${locale}${landing}?welcome=1`
      : `/${locale}/no-access${isAdmin(fresh) ? '?reason=admin' : ''}`,
  );
  await writeSession(out.cookies, { ...fresh, last: Date.now() }, cfg.secret, cfg.secureCookies);
  return out;
}
