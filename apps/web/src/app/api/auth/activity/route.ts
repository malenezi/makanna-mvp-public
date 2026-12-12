import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '../../../../auth/config';
import { noStore, sameOrigin } from '../../../../auth/http';
import { isIdle, readSession, writeChunks, writeSession } from '../../../../auth/session';

export const dynamic = 'force-dynamic';

/**
 * Idle watcher (C1.3). GET reports the seconds left without counting as activity; POST records activity
 * (user input on the page) unless the session has already gone idle.
 */
export async function GET(req: NextRequest) {
  const cfg = authConfig();
  const s = await readSession(req.cookies, cfg.secret);
  if (!s || isIdle(s))
    return NextResponse.json({ remaining: 0 }, { status: 401, headers: noStore });
  const remaining = Math.max(0, Math.floor((s.last + s.idle * 1000 - Date.now()) / 1000));
  return NextResponse.json({ remaining, idle: s.idle }, { headers: noStore });
}

export async function POST(req: NextRequest) {
  const cfg = authConfig();
  if (!sameOrigin(req, cfg)) return new NextResponse(null, { status: 403 });
  const s = await readSession(req.cookies, cfg.secret);
  if (!s || isIdle(s) || !cfg.secret) {
    const res = NextResponse.json({ remaining: 0 }, { status: 401, headers: noStore });
    writeChunks(res.cookies, null, cfg.secureCookies);
    return res;
  }
  const res = NextResponse.json({ remaining: s.idle, idle: s.idle }, { headers: noStore });
  await writeSession(res.cookies, { ...s, last: Date.now() }, cfg.secret, cfg.secureCookies);
  return res;
}
