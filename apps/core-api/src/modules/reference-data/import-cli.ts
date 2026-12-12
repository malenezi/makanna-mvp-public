import { readFile } from 'node:fs/promises';
import { loadConfig } from '../../config';
import { createSql } from '../../db/database';
import { InvalidDatasetError, ReferenceImporter } from './application/importer';

/**
 * `pnpm ref:import <dataset.json> [--draft]`: import a taxonomy version and publish it (default), or keep
 * it as a draft. `--if-absent` skips a version whose code already exists (repeatable deployments).
 * `pnpm ref:import --publish <version-code>` publishes a draft. Needs the owner
 * DATABASE_URL, because the application role can only read reference data.
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cfg = loadConfig();
  if (!cfg.databaseUrl) throw new Error('DATABASE_URL is not set');
  const sql = createSql(cfg.databaseUrl, 1);
  const importer = new ReferenceImporter();
  try {
    if (args[0] === '--publish' && args[1]) {
      await importer.publish(sql, args[1]);
      console.log(JSON.stringify({ msg: 'taxonomy version published', code: args[1] }));
      return;
    }
    const file = args.find((a) => !a.startsWith('--'));
    if (!file)
      throw new Error(
        'usage: ref:import <dataset.json> [--draft] [--if-absent] | --publish <code>',
      );
    const data: unknown = JSON.parse(await readFile(file, 'utf8'));
    const code = (data as { version?: { code?: unknown } }).version?.code;
    if (args.includes('--if-absent') && typeof code === 'string') {
      const [found] = await sql`SELECT 1 FROM ref.taxonomy_versions WHERE code = ${code}`;
      if (found) {
        console.log(JSON.stringify({ msg: 'taxonomy version already present, skipped', code }));
        return;
      }
    }
    const r = await importer.import(sql, data, { publish: !args.includes('--draft') });
    console.log(JSON.stringify({ msg: 'taxonomy version imported', ...r }));
  } catch (e) {
    if (e instanceof InvalidDatasetError) {
      console.error(e.message);
      process.exitCode = 1;
    } else throw e;
  } finally {
    await sql.end();
  }
}
void main();
