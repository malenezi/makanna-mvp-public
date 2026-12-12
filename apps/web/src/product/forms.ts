/**
 * Form helpers for server actions. Outcomes travel in the query string of the page the person returns
 * to (`?ok=<message key>` or `?error=<code>&fields=a,b`), so every screen works without client scripts.
 */
export const str = (f: FormData, k: string): string => (f.get(k)?.toString() ?? '').trim();
export const optStr = (f: FormData, k: string): string | null => str(f, k) || null;
export const optInt = (f: FormData, k: string): number | null => {
  const v = str(f, k).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : Number.NaN;
};
export const list = (f: FormData, k: string): string[] =>
  f
    .getAll(k)
    .map((v) => v.toString().trim())
    .filter(Boolean);

export function outcomeUrl(
  path: string,
  r: { ok: true } | { ok: false; code: string; fields: string[] },
  okKey: string,
  anchor = '',
): string {
  const q = new URLSearchParams();
  if (r.ok) q.set('ok', okKey);
  else {
    q.set('error', r.code);
    if (r.fields.length) q.set('fields', r.fields.join(','));
  }
  return `${path}?${q}${anchor ? `#${anchor}` : ''}`;
}

export interface Outcome {
  ok?: string;
  error?: string;
  fields: string[];
}

export function readOutcome(sp: Record<string, string | string[] | undefined>): Outcome {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const safe = (v: string | undefined) => (v && /^[A-Za-z_.-]{1,60}$/.test(v) ? v : undefined);
  return {
    ok: safe(one('ok')),
    error: safe(one('error')),
    fields: (one('fields') ?? '').split(',').filter((f) => /^[A-Za-z]{1,40}$/.test(f)),
  };
}
