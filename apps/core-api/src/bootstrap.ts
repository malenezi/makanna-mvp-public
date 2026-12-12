import { json } from 'express';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ProblemDetailsFilter } from './common/problem-details.filter';
import { apiSecurityHeaders } from './common/security/headers';
import { defaultRules, rateLimiter, type RateRule } from './common/security/rate-limit';
import { loadConfig } from './config';

/**
 * Shared by main and the tests, so tests exercise the same prefix, error format, headers and limits as
 * production.
 */
export function configureApp(
  app: INestApplication,
  options: { rateRules?: RateRule[] } = {},
): INestApplication {
  const cfg = loadConfig();
  const express = app as NestExpressApplication;
  express.disable('x-powered-by');
  // Client address behind the hosting proxy (number of trusted hops; 0 locally).
  express.set('trust proxy', cfg.security.trustProxyHops);
  // The raw bytes are kept for service-signature checks (T-05-01); the signature covers the exact body.
  // Internal AI routes carry extracted CV text and its offset map back to core (T-06-02), so they get a
  // larger limit; only a valid service signature is accepted on them (AuthGuard).
  app.use(
    '/api/v1/internal/ai-jobs',
    json({
      limit: cfg.security.internalJsonBodyLimit,
      verify: (req, _res, buf) => {
        (req as { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  express.useBodyParser('json', {
    limit: cfg.security.jsonBodyLimit,
    verify: (req: { rawBody?: Buffer }, _res: unknown, buf: Buffer) => {
      req.rawBody = buf;
    },
  });
  app.use(apiSecurityHeaders);
  if (cfg.security.rateLimit.enabled) {
    app.use(rateLimiter(options.rateRules ?? defaultRules(cfg.security.rateLimit)));
  }
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.setGlobalPrefix('api/v1', { exclude: ['health/(.*)'] });
  return app;
}
