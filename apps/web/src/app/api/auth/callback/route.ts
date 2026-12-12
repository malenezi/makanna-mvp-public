import type { NextRequest } from 'next/server';
import { authConfig } from '../../../../auth/config';
import { redirectTo } from '../../../../auth/http';
import { completeSignIn, type Flow } from '../../../../auth/oidc';
import { experienceForPath, isAdmin, landingFor, canEnter } from '../../../../auth/roles';
import { FLOW_COOKIE, unseal, writeSession } from '../../../../auth/session';

export const dynamic = 'force-dynamic';

/** Keycloak returns here; the session starts and each role lands in its own experience (SH-07 otherwise). */
export async function GET(req: NextRequest) {
  const cfg = authConfig();
  const flow = await unseal<Flow>(req.cookies.get(FLOW_COOKIE)?.value, cfg.secret);
  const locale = flow?.locale ?? 'ar';
  const code = req.nextUrl.searchParams.get('code');
  if (!cfg.secret || !flow || !code || req.nextUrl.searchParams.get('state') !== flow.state) {
    return redirectTo(cfg, `/${locale}`, 302);
  }
  const session = await completeSignIn(cfg, flow, code);
  if (!session) return redirectTo(cfg, `/${locale}`, 302);

  let target: string;
  const next = flow.next;
  const nextPath = next?.replace(/^\/(ar|en)(?=\/|$)/, '') ?? '';
  const nextExp = next ? experienceForPath(nextPath) : null;
  if (next && (!nextExp || canEnter(session, nextExp))) target = next;
  else {
    const landing = landingFor(session);
    target = landing
      ? `/${locale}${landing}`
      : `/${locale}/no-access${isAdmin(session) ? '?reason=admin' : ''}`;
  }
  const res = redirectTo(cfg, target, 302);
  await writeSession(res.cookies, session, cfg.secret, cfg.secureCookies);
  res.cookies.set(FLOW_COOKIE, '', { path: '/api/auth', maxAge: 0 });
  res.headers.set('cache-control', 'no-store');
  return res;
}
