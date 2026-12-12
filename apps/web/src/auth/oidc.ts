import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { AuthConfig } from './config';
import { isAdmin } from './roles';
import { maskIdentifier, type Session } from './session';

/** Authorization code + PKCE against Keycloak (ADR-004), without client secrets in the browser. */
const jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function keys(cfg: AuthConfig) {
  let k = jwks.get(cfg.issuer);
  if (!k) {
    k = createRemoteJWKSet(new URL(`${cfg.issuer}/protocol/openid-connect/certs`));
    jwks.set(cfg.issuer, k);
  }
  return k;
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(d));
}

export interface Flow {
  state: string;
  nonce: string;
  verifier: string;
  next: string | null;
  locale: string;
}

export function authorizeUrl(cfg: AuthConfig, flow: Flow, challenge: string): string {
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: 'code',
    scope: 'openid',
    redirect_uri: `${cfg.baseUrl}/api/auth/callback`,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    ui_locales: flow.locale,
  });
  return `${cfg.publicIssuer}/protocol/openid-connect/auth?${q}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  id_token?: string;
  expires_in: number;
}

async function tokenRequest(
  cfg: AuthConfig,
  body: Record<string, string>,
): Promise<TokenResponse | null> {
  const res = await fetch(`${cfg.issuer}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, ...body }),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  return (await res.json()) as TokenResponse;
}

async function verifyAccess(cfg: AuthConfig, token: string): Promise<JWTPayload> {
  const { payload } = await jwtVerify(token, keys(cfg), {
    issuer: cfg.publicIssuer,
    audience: 'makanna-api',
    algorithms: ['RS256', 'ES256'],
    clockTolerance: 5,
  });
  return payload;
}

function toSession(
  cfg: AuthConfig,
  t: TokenResponse,
  claims: JWTPayload,
  hint: string,
  last: number,
): Session {
  const roles = (
    (claims as { realm_access?: { roles?: string[] } }).realm_access?.roles ?? []
  ).filter((r) => typeof r === 'string');
  const est = (claims as { establishment_id?: unknown }).establishment_id;
  const principal = { roles, establishmentId: typeof est === 'string' ? est : null };
  return {
    sub: String(claims.sub),
    ...principal,
    hint,
    accessToken: t.access_token,
    accessExp: Date.now() + t.expires_in * 1000,
    refreshToken: t.refresh_token,
    idle: isAdmin(principal) ? cfg.adminIdleSeconds : cfg.idleSeconds,
    last,
  };
}

/** Exchanges the code, checks the ID token (issuer, audience, nonce) and the access token. */
export async function completeSignIn(
  cfg: AuthConfig,
  flow: Flow,
  code: string,
): Promise<Session | null> {
  const t = await tokenRequest(cfg, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: `${cfg.baseUrl}/api/auth/callback`,
    code_verifier: flow.verifier,
  });
  if (!t?.id_token) return null;
  try {
    const { payload: id } = await jwtVerify(t.id_token, keys(cfg), {
      issuer: cfg.publicIssuer,
      audience: cfg.clientId,
      algorithms: ['RS256', 'ES256'],
      clockTolerance: 5,
    });
    if (id.nonce !== flow.nonce) return null;
    const access = await verifyAccess(cfg, t.access_token);
    if (access.sub !== id.sub) return null;
    const username = (id as { preferred_username?: string }).preferred_username;
    return toSession(cfg, t, access, maskIdentifier(username), Date.now());
  } catch {
    return null;
  }
}

/** New tokens (and current roles) from the refresh token; null when the Keycloak session has ended. */
export async function refresh(cfg: AuthConfig, s: Session): Promise<Session | null> {
  const t = await tokenRequest(cfg, { grant_type: 'refresh_token', refresh_token: s.refreshToken });
  if (!t) return null;
  try {
    const access = await verifyAccess(cfg, t.access_token);
    if (access.sub !== s.sub) return null;
    return toSession(cfg, t, access, s.hint, s.last);
  } catch {
    return null;
  }
}

/** Ends the Keycloak session (back channel), so the next sign-in asks for a code again. */
export async function endSession(cfg: AuthConfig, s: Session): Promise<void> {
  await fetch(`${cfg.issuer}/protocol/openid-connect/logout`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, refresh_token: s.refreshToken }),
    cache: 'no-store',
  }).catch(() => undefined);
}
