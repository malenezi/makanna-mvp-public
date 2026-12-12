import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withContext } from '../../src/db/tenant';
import { buildApp } from '../support/app';
import { claims, tokenKit, type TokenKit } from '../support/tokens';
import { hasDb, openTestDb, type TestDb } from './db';
import { NON_TENANT_TABLES, TENANT_FIXTURES } from './tenant-fixtures';

const A = randomUUID();
const B = randomUUID();
const DELEGATE_A = randomUUID();
const HR_B = randomUUID();
const ADMIN = randomUUID();

describe.skipIf(!hasDb)('tenant isolation (T-03-07, T-03-09, ADR-005, C1.5)', () => {
  let db: TestDb;
  let app: INestApplication;
  let kit: TokenKit;

  beforeAll(async () => {
    db = await openTestDb();
    kit = await tokenKit();
    for (const fx of Object.values(TENANT_FIXTURES)) {
      await fx.insert(db.owner, A);
      await fx.insert(db.owner, B);
    }
    app = await buildApp(kit.verifier, db.app);
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  const get = async (path: string, c: Record<string, unknown>) =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${await kit.sign(c)}`);

  describe('through the API', () => {
    it('a delegate reads their own establishment', async () => {
      const res = await get(
        `/api/v1/establishments/${A}`,
        claims(DELEGATE_A, ['employer_delegate'], A),
      );
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: A, status: 'active' });
    });

    it("another tenant's establishment is 404, not 403", async () => {
      const res = await get(
        `/api/v1/establishments/${B}`,
        claims(DELEGATE_A, ['employer_delegate'], A),
      );
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      const back = await get(`/api/v1/establishments/${A}`, claims(HR_B, ['employer_hr'], B));
      expect(back.status).toBe(404);
    });

    it('an employer token without an establishment sees nothing', async () => {
      const res = await get(
        `/api/v1/establishments/${A}`,
        claims(DELEGATE_A, ['employer_delegate']),
      );
      expect(res.status).toBe(404);
    });

    it('a malformed id is 404', async () => {
      const res = await get(
        '/api/v1/establishments/not-a-uuid',
        claims(DELEGATE_A, ['employer_delegate'], A),
      );
      expect(res.status).toBe(404);
    });

    it('the administrator reads any establishment', async () => {
      const res = await get(`/api/v1/establishments/${B}`, claims(ADMIN, ['platform_admin']));
      expect(res.status).toBe(200);
    });
  });

  describe('directly in SQL with the application role', () => {
    const ctxA = { userId: DELEGATE_A, role: 'employer_delegate', establishmentId: A };

    it('without context the application role sees no tenant rows', async () => {
      for (const table of Object.keys(TENANT_FIXTURES)) {
        const [r] = await db.app.unsafe(`SELECT count(*)::int AS n FROM ${table}`);
        expect(r!.n, table).toBe(0);
      }
    });

    it("with tenant A context, no table shows tenant B's rows", async () => {
      for (const [table, fx] of Object.entries(TENANT_FIXTURES)) {
        const n = await withContext(db.app, ctxA, async (tx) => {
          const [r] = await tx.unsafe(
            `SELECT count(*)::int AS n FROM ${table} WHERE ${fx.tenantColumn} = $1`,
            [B],
          );
          return r!.n as number;
        });
        expect(n, table).toBe(0);
      }
    });

    it("tenant A cannot change tenant B's rows", async () => {
      const changed = await withContext(db.app, ctxA, async (tx) => {
        const r = await tx`UPDATE core.establishments SET name_ar = 'تعديل' WHERE id = ${B}`;
        return r.count;
      });
      expect(changed).toBe(0);
    });

    it('tenant A cannot insert rows for another tenant', async () => {
      await expect(
        withContext(
          db.app,
          ctxA,
          (tx) =>
            tx`INSERT INTO core.establishments (id, name_ar) VALUES (${randomUUID()}, 'منشأة')`,
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it('the context ends with the transaction (no leak through the pool)', async () => {
      await withContext(db.app, ctxA, async () => undefined);
      const rows =
        await db.app`SELECT coalesce(current_setting('app.establishment_id', true), '') AS e`;
      expect(rows[0]!.e).toBe('');
    });

    it('a reviewer has no implicit platform access', async () => {
      const n = await withContext(
        db.app,
        { userId: ADMIN, role: 'reviewer', establishmentId: null },
        async (tx) => {
          const [r] = await tx`SELECT count(*)::int AS n FROM core.establishments`;
          return r!.n as number;
        },
      );
      expect(n).toBe(0);
    });
  });

  describe('harness coverage', () => {
    it('every core table is tenant-scoped with a forced policy, or explicitly listed as not', async () => {
      const tables = await db.owner<
        {
          name: string;
          rls: boolean;
          forced: boolean;
          has_policy: boolean;
          has_tenant_col: boolean;
        }[]
      >`
        SELECT n.nspname || '.' || c.relname AS name, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
          EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid) AS has_policy,
          EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema = n.nspname
                  AND k.table_name = c.relname AND k.column_name = 'establishment_id') AS has_tenant_col
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'core' AND c.relkind IN ('r', 'p')`;
      expect(tables.length).toBeGreaterThan(0);
      for (const t of tables) {
        if (NON_TENANT_TABLES[t.name]) {
          expect(
            t.has_tenant_col,
            `${t.name} is listed as non-tenant but has establishment_id`,
          ).toBe(false);
          continue;
        }
        expect(t.rls && t.forced && t.has_policy, `${t.name} needs core.apply_tenant_policy`).toBe(
          true,
        );
        expect(TENANT_FIXTURES[t.name], `${t.name} needs a cross-tenant fixture`).toBeDefined();
      }
    });
  });
});
