import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';

export const MIGRATIONS_DIR = join(__dirname, '..', '..', 'src', 'db', 'migrations');

/** Forward migrations in order. `*.down.sql` files are reviewed rollbacks, applied by hand only. */
export function migrationFiles(dir = MIGRATIONS_DIR): string[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql'))
    .sort();
}

/** Applies SQL migrations in order. The URL comes from the environment, never from the repo. */
export async function runMigrations(url: string, log = console.log): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    await sql`CREATE TABLE IF NOT EXISTS public.schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())`;
    for (const file of migrationFiles()) {
      const done = await sql`SELECT 1 FROM public.schema_migrations WHERE name = ${file}`;
      if (done.length) continue;
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
        await tx`INSERT INTO public.schema_migrations (name) VALUES (${file})`;
      });
      log(`applied ${file}`);
    }
  } finally {
    await sql.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  void runMigrations(url);
}
