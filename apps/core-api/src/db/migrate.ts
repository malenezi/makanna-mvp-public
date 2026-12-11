import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';

/** Applies SQL migrations in order. DATABASE_URL comes from the environment, never from the repo. */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const sql = postgres(url, { max: 1 });
  const dir = join(__dirname, '..', '..', 'src', 'db', 'migrations');
  await sql`CREATE TABLE IF NOT EXISTS public.schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())`;
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const done = await sql`SELECT 1 FROM public.schema_migrations WHERE name = ${file}`;
    if (done.length) continue;
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, file), 'utf8'));
      await tx`INSERT INTO public.schema_migrations (name) VALUES (${file})`;
    });
    console.log(`applied ${file}`);
  }
  await sql.end();
}
void main();
