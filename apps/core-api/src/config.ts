/**
 * Typed configuration (T-01-03). Values come from the environment only; nothing secret lives in the repo.
 * Open decisions are configuration with their doc 16 provisional values, never constants in code.
 */
export interface AppConfig {
  port: number;
  databaseUrl: string | undefined;
  auditAnchorDir: string;
  oidc: { issuer: string; audience: string; jwksUrl: string | undefined };
  invitations: {
    ttlHours: number;
    /** OD-21 (open): who may invite seekers. Provisional value, doc 16: both. */
    seekerSources: Array<'platform' | 'establishment'>;
    /** OD-21: until decided, invitations go to synthetic test contacts only. */
    syntheticOnly: boolean;
  };
  /**
   * Keycloak admin access for the identity directory (service client `makanna-core`). When absent, role
   * grants are recorded in the platform only, which production refuses.
   */
  keycloak: { baseUrl: string; realm: string; clientId: string; clientSecret: string } | undefined;
  /**
   * T-04-05. Size bands offered at registration (EM-01). The sources name a size band but define none;
   * provisional codes until the Client confirms them (labels live in the web catalogues).
   */
  establishments: { sizeBands: string[] };
  /**
   * T-04-10. Vacancy lists and thresholds the sources name but do not define (provisional, Client
   * confirms), and the HR officer's vacancy scope (OD-15, doc 19 §10: `assigned` by default).
   */
  vacancies: {
    contractTypes: string[];
    qualificationLevels: string[];
    languageLevels: string[];
    descriptionMinLength: number;
    levelBands: Array<{ code: string; minYears: number }>;
    hrScope: 'assigned' | 'all';
  };
  production: boolean;
  /** T-11-01 AppSec baseline. */
  security: {
    trustProxyHops: number;
    jsonBodyLimit: string;
    /** Body limit on the signed internal AI routes, which carry extracted CV text (T-06-02). */
    internalJsonBodyLimit: string;
    rateLimit: { enabled: boolean; defaultPerMinute: number; tokenPerMinute: number };
  };
  webBaseUrl: string;
  devOutboxDir: string;
  /**
   * T-04-08 object storage. `dev-fs` keeps objects in a local folder with signed upload URLs served by this
   * API (synthetic data only; production refuses it); `none` leaves the port unconnected.
   */
  storage: {
    driver: 'dev-fs' | 'none';
    devDir: string;
    publicBaseUrl: string;
    uploadSecret: string | undefined;
  };
  valkeyUrl: string;
  /**
   * T-05-01. The internal AI service: base URL and the shared secret for signed service-to-service calls
   * in both directions. No secret means no AI calls are accepted; production refuses to start without it
   * once a URL is set.
   */
  ai: {
    baseUrl: string | undefined;
    serviceSecret: string | undefined;
    /** T-06-02. Attempts before a CV that cannot be processed stops being retried (provisional). */
    cvMaxAttempts: number;
    /** T-06-02. Seconds before a failed CV processing attempt is retried (provisional). */
    cvRetryAfterSeconds: number;
    /** T-06-02 (C2.4). Target seconds from upload to a shown result; 95 % of uploads should meet it. */
    cvSlaSeconds: number;
  };
}

function list<T extends string>(
  name: string,
  allowed: readonly T[],
  fallback: T[],
  env: NodeJS.ProcessEnv,
): T[] {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const items = raw
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  for (const i of items)
    if (!(allowed as readonly string[]).includes(i)) throw new Error(`${name}: unknown value ${i}`);
  return items as T[];
}

function bool(name: string, fallback: boolean, env: NodeJS.ProcessEnv): boolean {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (raw !== 'true' && raw !== 'false') throw new Error(`${name} must be true or false`);
  return raw === 'true';
}

function int(name: string, fallback: number, env: NodeJS.ProcessEnv): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

/** Comma-separated lowercase codes; a malformed code is a configuration error, not silently dropped. */
function codes(raw: string | undefined, fallback: string): string[] {
  const items = (raw || fallback)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  for (const i of items)
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(i)) throw new Error(`invalid configuration code ${i}`);
  return items;
}

/** `entry:0,mid:3,senior:7`: level codes with the minimum years of experience. */
function levelBands(raw: string): Array<{ code: string; minYears: number }> {
  return raw.split(',').map((pair) => {
    const [code, years] = pair.split(':').map((x) => x.trim());
    const n = Number(years);
    if (!code || !/^[a-z][a-z0-9_]{0,31}$/.test(code) || !Number.isInteger(n) || n < 0)
      throw new Error(`VACANCY_LEVEL_BANDS: invalid band ${pair}`);
    return { code, minYears: n };
  });
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: int('PORT', 3001, env),
    databaseUrl: env.DATABASE_URL || undefined,
    auditAnchorDir: env.AUDIT_ANCHOR_DIR ?? 'var/audit-anchors',
    oidc: {
      issuer: env.OIDC_ISSUER ?? 'http://localhost:8080/realms/makanna',
      audience: env.OIDC_AUDIENCE ?? 'makanna-api',
      jwksUrl: env.OIDC_JWKS_URL || undefined,
    },
    invitations: {
      ttlHours: int('INVITATION_TTL_HOURS', 72, env),
      seekerSources: list(
        'INVITATION_SEEKER_SOURCES',
        ['platform', 'establishment'] as const,
        ['platform', 'establishment'],
        env,
      ),
      syntheticOnly: bool('INVITATIONS_SYNTHETIC_ONLY', true, env),
    },
    keycloak: env.KEYCLOAK_CLIENT_SECRET
      ? {
          baseUrl: env.KEYCLOAK_URL ?? 'http://localhost:8080',
          realm: env.KEYCLOAK_REALM ?? 'makanna',
          clientId: env.KEYCLOAK_CLIENT_ID ?? 'makanna-core',
          clientSecret: env.KEYCLOAK_CLIENT_SECRET,
        }
      : undefined,
    establishments: {
      sizeBands: codes(env.ESTABLISHMENT_SIZE_BANDS, 'micro,small,medium,large'),
    },
    vacancies: {
      contractTypes: codes(env.VACANCY_CONTRACT_TYPES, 'full_time,part_time,temporary'),
      qualificationLevels: codes(
        env.VACANCY_QUALIFICATION_LEVELS,
        'none,secondary,diploma,bachelor,master,doctorate',
      ),
      languageLevels: codes(env.VACANCY_LANGUAGE_LEVELS, 'basic,good,fluent,native'),
      descriptionMinLength: int('VACANCY_DESCRIPTION_MIN_LENGTH', 80, env),
      levelBands: levelBands(env.VACANCY_LEVEL_BANDS || 'entry:0,mid:3,senior:7'),
      hrScope: list('HR_VACANCY_SCOPE', ['assigned', 'all'] as const, ['assigned'], env)[0]!,
    },
    production: env.NODE_ENV === 'production',
    security: {
      trustProxyHops: int('TRUST_PROXY_HOPS', 0, env),
      jsonBodyLimit: env.JSON_BODY_LIMIT ?? '100kb',
      internalJsonBodyLimit: env.INTERNAL_JSON_BODY_LIMIT ?? '4mb',
      rateLimit: {
        enabled: bool('RATE_LIMIT_ENABLED', true, env),
        defaultPerMinute: int('RATE_LIMIT_DEFAULT_PER_MINUTE', 300, env),
        tokenPerMinute: int('RATE_LIMIT_TOKEN_PER_MINUTE', 20, env),
      },
    },
    webBaseUrl: env.WEB_BASE_URL ?? 'http://localhost:3000',
    devOutboxDir: env.DEV_OUTBOX_DIR ?? 'var/dev-outbox',
    storage: {
      driver: list('STORAGE_DRIVER', ['dev-fs', 'none'] as const, ['dev-fs'], env)[0]!,
      devDir: env.DEV_STORAGE_DIR ?? 'var/dev-storage',
      publicBaseUrl: env.STORAGE_PUBLIC_BASE_URL ?? `http://localhost:${env.PORT || 3001}`,
      uploadSecret: env.STORAGE_UPLOAD_SECRET || undefined,
    },
    valkeyUrl: env.VALKEY_URL ?? 'redis://localhost:6379',
    ai: aiConfig(env),
  };
}

function aiConfig(env: NodeJS.ProcessEnv): AppConfig['ai'] {
  const baseUrl = env.AI_SERVICE_URL || undefined;
  const serviceSecret = env.AI_SERVICE_SECRET || undefined;
  if (serviceSecret !== undefined && serviceSecret.length < 32)
    throw new Error('AI_SERVICE_SECRET must be at least 32 characters');
  if (env.NODE_ENV === 'production' && baseUrl && !serviceSecret)
    throw new Error('AI_SERVICE_SECRET is required when AI_SERVICE_URL is set in production');
  return {
    baseUrl,
    serviceSecret,
    cvMaxAttempts: int('CV_PROCESSING_MAX_ATTEMPTS', 3, env),
    cvRetryAfterSeconds: int('CV_PROCESSING_RETRY_AFTER_SECONDS', 300, env),
    cvSlaSeconds: int('CV_PROCESSING_SLA_SECONDS', 60, env),
  };
}
