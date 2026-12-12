import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '../../../../auth/config';
import { localeOf, redirectTo, sameOrigin } from '../../../../auth/http';
import { endSession } from '../../../../auth/oidc';
import { readSession, writeChunks } from '../../../../auth/session';

export const dynamic = 'force-dynamic';

/** Ends the platform and Keycloak sessions. POST from our own pages only. */
export async function POST(req: NextRequest) {
  const cfg = authConfig();
  if (!sameOrigin(req, cfg)) return new NextResponse(null, { status: 403 });
  const form = await req.formData().catch(() => null);
  const locale = localeOf(form?.get('locale')?.toString());
  const s = await readSession(req.cookies, cfg.secret);
  if (s) await endSession(cfg, s);
  const res = redirectTo(cfg, `/${locale}?signedOut=1`);
  writeChunks(res.cookies, null, cfg.secureCookies);
  return res;
}
