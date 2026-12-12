import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { authConfig } from './auth/config';
import { refresh } from './auth/oidc';
import { canEnter, experienceForPath } from './auth/roles';
import { isIdle, readSession, writeChunks, writeSession } from './auth/session';
import { routing } from './i18n/routing';
import { splitLocale } from './shell/navigation';

const intl = createMiddleware(routing);

/**
 * Server-side gate for the role experiences (T-03-05, C1.3): no session → sign-in; idle → session
 * expired (SH-07); wrong role → denied (SH-07). Navigation counts as activity; tokens are refreshed
 * here, so roles granted in Keycloak (an accepted invitation) take effect on the next request.
 */
export default async function middleware(req: NextRequest) {
  const { locale, path } = splitLocale(req.nextUrl.pathname, routing.locales);
  const exp = locale ? experienceForPath(path) : null;
  if (!exp) return intl(req);

  const cfg = authConfig();
  const signIn = () => {
    const url = new URL('/api/auth/sign-in', req.url);
    url.searchParams.set('next', req.nextUrl.pathname + req.nextUrl.search);
    url.searchParams.set('locale', locale!);
    return NextResponse.redirect(url, 302);
  };
  let s = await readSession(req.cookies, cfg.secret);
  if (!s || !cfg.secret) return signIn();
  if (isIdle(s)) {
    const res = NextResponse.redirect(new URL(`/${locale}/session-expired`, req.url), 302);
    writeChunks(res.cookies, null, cfg.secureCookies);
    return res;
  }
  if (s.accessExp - Date.now() < 30_000) {
    const fresh = await refresh(cfg, s);
    if (!fresh) {
      const res = signIn();
      writeChunks(res.cookies, null, cfg.secureCookies);
      return res;
    }
    s = fresh;
  }
  s = { ...s, last: Date.now() };
  const res = canEnter(s, exp)
    ? intl(req)
    : NextResponse.rewrite(new URL(`/${locale}/denied`, req.url), { status: 403 });
  await writeSession(res.cookies, s, cfg.secret, cfg.secureCookies);
  res.headers.set('cache-control', 'no-store');
  return res;
}

export const config = { matcher: ['/((?!api|_next|.*\\..*).*)'] };
