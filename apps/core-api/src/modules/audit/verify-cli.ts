import { loadConfig } from '../../config';
import { createSql } from '../../db/database';
import { AuditVerifier } from './application/audit-verifier';
import { FileAnchorSink } from './infrastructure/anchor-sink';

/** `pnpm audit:verify`: verify the chain and anchor the head. Exit code 1 on any break (scheduled daily). */
async function main(): Promise<void> {
  const cfg = loadConfig();
  if (!cfg.databaseUrl) throw new Error('DATABASE_URL is not set');
  const sql = createSql(cfg.databaseUrl, 1);
  try {
    const verifier = new AuditVerifier();
    const v = await verifier.verify(sql);
    console.log(JSON.stringify({ msg: 'audit chain verified', ...v }));
    if (!v.ok) process.exitCode = 1;
    else await verifier.anchor(sql, new FileAnchorSink(cfg.auditAnchorDir));
  } finally {
    await sql.end();
  }
}
void main();
