/**
 * Web sign-in settings (T-03-05). Values come from the environment; nothing secret lives in the repository.
 * `SESSION_SECRET` (≥ 32 characters) is required wherever sign-in is used; without it no session exists.
 */
export interface AuthConfig {
  /** Issuer as the browser sees it (redirects). */
  publicIssuer: string;
  /** Issuer as the server reaches it (token, logout, keys). Same as publicIssuer outside containers. */
  issuer: string;
  clientId: string;
  baseUrl: string;
  coreApiUrl: string;
  /** Idle timeouts in seconds (C1.3): 30 min, 15 min for administrators. */
  idleSeconds: number;
  adminIdleSeconds: number;
  secret: string | undefined;
  secureCookies: boolean;
}

const minutes = (raw: string | undefined, fallback: number) => {
  const n = Number(raw);
  return (Number.isFinite(n) && n > 0 ? n : fallback) * 60;
};

export function authConfig(env: Record<string, string | undefined> = process.env): AuthConfig {
  const publicIssuer = env.OIDC_ISSUER ?? 'http://localhost:8080/realms/makanna';
  const baseUrl = (env.APP_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const secret =
    env.SESSION_SECRET && env.SESSION_SECRET.length >= 32 ? env.SESSION_SECRET : undefined;
  return {
    publicIssuer,
    issuer: env.OIDC_INTERNAL_ISSUER || publicIssuer,
    clientId: env.OIDC_CLIENT_ID ?? 'makanna-web',
    baseUrl,
    coreApiUrl: (env.CORE_API_URL ?? 'http://localhost:3001').replace(/\/$/, ''),
    idleSeconds: minutes(env.SESSION_IDLE_MINUTES, 30),
    adminIdleSeconds: minutes(env.ADMIN_SESSION_IDLE_MINUTES, 15),
    secret,
    secureCookies: baseUrl.startsWith('https://'),
  };
}
