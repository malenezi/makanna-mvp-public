import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { runMigrations } from '../../src/db/migrate';
import { createSql, type Sql } from '../../src/db/database';

/**
 * Integration database. CI provides PostgreSQL 16 + pgvector as a service container; locally any
 * disposable database works. DATABASE_URL must be an owner/superuser URL for a throwaway database.
 * The application connects as a separate non-owner login so grants and row-level security apply.
 */
export const OWNER_URL = process.env.DATABASE_URL ?? '';
export const hasDb = OWNER_URL !== '';

const APP_ROLE = 'makanna_app_test';

export interface TestDb {
  owner: Sql;
  app: Sql;
  close(): Promise<void>;
}

export async function openTestDb(): Promise<TestDb> {
  await runMigrations(OWNER_URL, () => undefined);
  // A fresh random password per run: nothing to commit, nothing to leak.
  const appPassword = randomBytes(18).toString('hex');
  const owner = postgres(OWNER_URL, { max: 4, onnotice: () => undefined });
  await owner.unsafe(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
      CREATE ROLE ${APP_ROLE} LOGIN;
    END IF;
  END $$;
  ALTER ROLE ${APP_ROLE} PASSWORD '${appPassword}';
  GRANT app_rw, app_audit_writer TO ${APP_ROLE};`);
  const u = new URL(OWNER_URL);
  u.username = APP_ROLE;
  u.password = appPassword;
  const app = createSql(u.toString(), 8);
  return {
    owner,
    app,
    async close() {
      await app.end();
      await owner.end();
    },
  };
}
