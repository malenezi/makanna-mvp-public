import type { NextFunction, Request, Response } from 'express';

/**
 * Request rate limits (T-11-01, ASVS V11.1, OWASP API4). Runs before authentication so floods never reach
 * token verification. Keyed by client address; the store is in memory per instance until a shared store
 * (Valkey) is needed for more than one instance.
 */
export interface RateRule {
  /** Matches the path without query string. */
  pattern: RegExp;
  method?: string;
  limit: number;
  windowSeconds: number;
  name: string;
}

export interface RateStore {
  /** Increments the counter for key in the current window; returns the count and window reset time. */
  hit(key: string, windowSeconds: number, now: number): { count: number; resetAt: number };
}

export class MemoryRateStore implements RateStore {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  hit(key: string, windowSeconds: number, now: number) {
    let w = this.windows.get(key);
    if (!w || w.resetAt <= now) {
      w = { count: 0, resetAt: now + windowSeconds * 1000 };
      this.windows.set(key, w);
      if (this.windows.size > 50_000) this.sweep(now);
    }
    w.count++;
    return { ...w };
  }
  private sweep(now: number) {
    for (const [k, v] of this.windows) if (v.resetAt <= now) this.windows.delete(k);
  }
}

export interface RateLimitSettings {
  enabled: boolean;
  defaultPerMinute: number;
  tokenPerMinute: number;
}

/** Public token endpoints (invitation preview and acceptance) get a tight limit against guessing. */
export function defaultRules(s: RateLimitSettings): RateRule[] {
  return [
    {
      name: 'invitation-preview',
      pattern: /^\/api\/v1\/invitations\/preview\//,
      method: 'GET',
      limit: s.tokenPerMinute,
      windowSeconds: 60,
    },
    {
      name: 'invitation-accept',
      pattern: /^\/api\/v1\/invitations\/accept$/,
      method: 'POST',
      limit: s.tokenPerMinute,
      windowSeconds: 60,
    },
    { name: 'default', pattern: /^\/api\//, limit: s.defaultPerMinute, windowSeconds: 60 },
  ];
}

export function rateLimiter(rules: RateRule[], store: RateStore = new MemoryRateStore()) {
  return (req: Request, res: Response, next: NextFunction) => {
    const path = req.path;
    const rule = rules.find((r) => r.pattern.test(path) && (!r.method || r.method === req.method));
    if (!rule) return next();
    const now = Date.now();
    const { count, resetAt } = store.hit(
      `${rule.name}:${req.ip ?? 'unknown'}`,
      rule.windowSeconds,
      now,
    );
    res.setHeader('RateLimit-Limit', String(rule.limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, rule.limit - count)));
    if (count <= rule.limit) return next();
    const retry = Math.max(1, Math.ceil((resetAt - now) / 1000));
    res.status(429).setHeader('Retry-After', String(retry)).type('application/problem+json').json({
      type: 'https://makanna.invalid/problems/429',
      title: 'Too many requests',
      status: 429,
      instance: req.originalUrl,
      code: 'RATE_LIMITED',
    });
  };
}
