import { NextResponse, type NextRequest } from 'next/server';
import type { AuthConfig } from './config';

const LOCALES = ['ar', 'en'];
export const localeOf = (raw: string | null | undefined) =>
  raw && LOCALES.includes(raw) ? raw : 'ar';

/** State-changing requests must come from our own pages (CSRF defence besides SameSite=Lax cookies). */
export function sameOrigin(req: NextRequest, cfg: AuthConfig): boolean {
  const origin = req.headers.get('origin');
  return origin !== null && origin === new URL(cfg.baseUrl).origin;
}

export const redirectTo = (cfg: AuthConfig, path: string, status = 303) =>
  NextResponse.redirect(new URL(path, cfg.baseUrl), status);

export const noStore = { 'cache-control': 'no-store' };
