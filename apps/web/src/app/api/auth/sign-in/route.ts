import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '../../../../auth/config';
import { localeOf } from '../../../../auth/http';
import { authorizeUrl, pkceChallenge, randomToken, type Flow } from '../../../../auth/oidc';
import { safeNext } from '../../../../auth/roles';
import { FLOW_COOKIE, seal } from '../../../../auth/session';

export const dynamic = 'force-dynamic';

/** SH-01 → SH-02: starts the code + PKCE flow; the Keycloak theme handles the OTP screens. */
export async function GET(req: NextRequest) {
  const cfg = authConfig();
  if (!cfg.secret) return new NextResponse('Sign-in is not configured', { status: 503 });
  const flow: Flow = {
    state: randomToken(),
    nonce: randomToken(),
    verifier: randomToken(48),
    next: safeNext(req.nextUrl.searchParams.get('next')),
    locale: localeOf(req.nextUrl.searchParams.get('locale')),
  };
  const res = NextResponse.redirect(
    authorizeUrl(cfg, flow, await pkceChallenge(flow.verifier)),
    302,
  );
  res.cookies.set(FLOW_COOKIE, await seal(flow, cfg.secret, 600), {
    httpOnly: true,
    secure: cfg.secureCookies,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 600,
  });
  res.headers.set('cache-control', 'no-store');
  return res;
}
