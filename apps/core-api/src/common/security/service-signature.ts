import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Service-to-service request signing between core-api and ai-service (T-05-01, doc 04 §6). No user token
 * crosses this boundary. Header: `X-Makanna-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256>` over
 * `METHOD\nPATH\nT\nSHA256(body)`. The receiver refuses a stale or future timestamp (replay window), so a
 * captured request cannot be replayed later. The Python side (`makanna_ai/security/signature.py`) implements
 * the same scheme; `test/service-signature.test.ts` and the Python tests share one vector.
 */
export const SIGNATURE_HEADER = 'x-makanna-signature';
export const REPLAY_WINDOW_SECONDS = 300;

const digest = (body: Buffer | string) => createHash('sha256').update(body).digest('hex');

function mac(
  secret: string,
  method: string,
  path: string,
  t: number,
  body: Buffer | string,
): string {
  const base = `${method.toUpperCase()}\n${path}\n${t}\n${digest(body)}`;
  return createHmac('sha256', secret).update(base).digest('hex');
}

export function signRequest(
  secret: string,
  method: string,
  path: string,
  body: Buffer | string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  return `t=${nowSeconds},v1=${mac(secret, method, path, nowSeconds, body)}`;
}

export function verifyRequest(
  secret: string,
  header: string | undefined,
  method: string,
  path: string,
  body: Buffer | string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !header || header.length > 200) return false;
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(nowSeconds - t) > REPLAY_WINDOW_SECONDS) return false;
  if (typeof parts.v1 !== 'string' || !/^[0-9a-f]{64}$/.test(parts.v1)) return false;
  const expected = Buffer.from(mac(secret, method, path, t, body), 'hex');
  return timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'));
}
