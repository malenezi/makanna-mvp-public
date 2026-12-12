import { redirect } from 'next/navigation';
import { authConfig } from '../auth/config';
import { currentSession } from '../auth/server';

/**
 * Server-side calls to the core API with the signed-in person's access token (increment 2 screens).
 * Tokens stay on the server; the browser only ever talks to this app. Every authorization decision is
 * the core API's: these screens show what it returns and never decide access themselves.
 */
export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; fields: string[] };

export interface CallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Create and transition commands carry an Idempotency-Key (from the form, so a double submit is one). */
  idempotencyKey?: string;
}

/** «title is invalid; city is invalid» → ['title', 'city'] for highlighting fields. */
export function fieldsFromDetail(detail: unknown): string[] {
  if (typeof detail !== 'string') return [];
  const out = new Set<string>();
  for (const part of detail.split(';')) {
    const m = /^\s*([A-Za-z]+)(?:\[\d+\])?/.exec(part);
    if (m) out.add(m[1]!);
  }
  return [...out];
}

export async function coreApi<T>(path: string, opts: CallOptions = {}): Promise<ApiResult<T>> {
  const session = await currentSession();
  if (!session) redirect('/api/auth/sign-in');
  const headers: Record<string, string> = { authorization: `Bearer ${session.accessToken}` };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  let res: Response;
  try {
    res = await fetch(`${authConfig().coreApiUrl}/api/v1${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
    });
  } catch {
    return { ok: false, status: 0, code: 'UNAVAILABLE', fields: [] };
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return { ok: true, status: res.status, data: body as T };
  const problem = (body ?? {}) as { code?: string; detail?: string };
  return {
    ok: false,
    status: res.status,
    code: problem.code ?? 'UNKNOWN',
    fields: fieldsFromDetail(problem.detail),
  };
}

/** A read that a page needs: absent → 404 page; other failures are shown by the page's error state. */
export async function load<T>(
  path: string,
): Promise<{ data: T } | { error: string; status: number }> {
  const r = await coreApi<T>(path);
  if (r.ok) return { data: r.data };
  return { error: r.code, status: r.status };
}
