import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { parse } from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ROLES, allPermissions, isAllowed, type Role } from '../src/modules/identity-access';
import { buildApp } from './support/app';
import { discoverRoutes } from './support/routes';
import { claims, tokenKit, type TokenKit } from './support/tokens';

/**
 * T-03-08: generated permission-matrix test. Every OpenAPI operation × every role is called with a real
 * signed token. Allowed roles must get past the guard (never 401/403); other roles must get 403.
 * Fails when an operation lacks x-permission, names an unknown permission, or differs from the code.
 */
interface Operation {
  method: string;
  path: string;
  operationId: string;
  permission: string | undefined;
}

const spec = parse(
  readFileSync(require.resolve('@makanna/contracts/openapi/core.yaml'), 'utf8'),
) as { paths: Record<string, Record<string, { operationId: string; 'x-permission'?: string }>> };

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const operations: Operation[] = Object.entries(spec.paths).flatMap(([path, item]) =>
  Object.entries(item)
    .filter(([m]) => METHODS.includes(m))
    .map(([method, op]) => ({
      method,
      path,
      operationId: op.operationId,
      permission: op['x-permission'],
    })),
);
// `service` operations take a signed service call instead of a user token (T-05-01); tested on their own.
const guarded = operations.filter((o) => o.permission !== 'public' && o.permission !== 'service');
const EMPLOYER: Role[] = ['employer_delegate', 'employer_hr'];

describe('permission matrix: contract and code agree (T-03-08)', () => {
  it('every operation declares a known x-permission', () => {
    const known = new Set([...allPermissions(), 'public', 'service']);
    for (const op of operations) {
      expect(op.permission, `${op.operationId} lacks x-permission`).toBeDefined();
      expect(
        known.has(op.permission!),
        `${op.operationId}: unknown permission ${op.permission}`,
      ).toBe(true);
    }
  });

  it('every route in the code is in the contract with the same permission, and the reverse', () => {
    const routes = discoverRoutes(AppModule);
    const key = (m: string, p: string) => `${m.toUpperCase()} ${p}`;
    const fromCode = new Map(routes.map((r) => [key(r.method, r.path), r.permission]));
    const fromSpec = new Map(operations.map((o) => [key(o.method, o.path), o.permission]));
    for (const [k, perm] of fromCode) {
      expect(fromSpec.has(k), `${k} is implemented but not in core.yaml`).toBe(true);
      expect(perm, `${k} has no @Permission or @Public`).not.toBeNull();
      expect(perm, `${k} permission differs from x-permission`).toBe(fromSpec.get(k));
    }
    for (const k of fromSpec.keys())
      expect(fromCode.has(k), `${k} is in core.yaml but not implemented`).toBe(true);
  });

  it('every matrix permission is used by at least one operation', () => {
    const used = new Set(operations.map((o) => o.permission));
    for (const p of allPermissions()) expect(used.has(p), `${p} is unused`).toBe(true);
  });
});

describe('permission matrix: every operation × every role (T-03-08, A-1)', () => {
  let app: INestApplication;
  let kit: TokenKit;
  let prevLimit: string | undefined;
  beforeAll(async () => {
    kit = await tokenKit();
    // Every operation × role comes from one client within a minute; the general limit (tested in
    // security-baseline.e2e.test.ts) would answer 429 before the guard once there are > 300 calls.
    prevLimit = process.env.RATE_LIMIT_DEFAULT_PER_MINUTE;
    process.env.RATE_LIMIT_DEFAULT_PER_MINUTE = '100000';
    app = await buildApp(kit.verifier);
  });
  afterAll(async () => {
    if (prevLimit === undefined) delete process.env.RATE_LIMIT_DEFAULT_PER_MINUTE;
    else process.env.RATE_LIMIT_DEFAULT_PER_MINUTE = prevLimit;
    await app?.close();
  });

  const cases = guarded.flatMap((op) => ROLES.map((role) => ({ op, role })));

  it.each(cases.map((c) => [c.op.operationId, c.role, c] as const))(
    '%s as %s',
    async (_id, _role, { op, role }) => {
      const path = op.path.replace(/\{[^}]+\}/g, () => randomUUID());
      const token = await kit.sign(
        claims(randomUUID(), [role], EMPLOYER.includes(role) ? randomUUID() : undefined),
      );
      const res = await (
        request(app.getHttpServer()) as unknown as Record<string, (p: string) => request.Test>
      )[op.method]!(path)
        .set('Authorization', `Bearer ${token}`)
        .send({});
      if (isAllowed(op.permission!, [role])) {
        expect([401, 403], `${role} should pass the guard on ${op.operationId}`).not.toContain(
          res.status,
        );
      } else {
        expect(res.status, `${role} must be refused on ${op.operationId}`).toBe(403);
      }
    },
  );

  it('covers 100 % of guarded operations × roles', () => {
    expect(cases.length).toBe(guarded.length * ROLES.length);
    expect(guarded.length).toBeGreaterThan(0);
  });
});
