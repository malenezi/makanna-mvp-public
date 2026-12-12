import { loadConfig } from '../../config';
import { createSql } from '../../db/database';
import { BullMqPublisher } from './bullmq-publisher';
import { OutboxRelay } from './outbox';

/** `pnpm outbox:relay [--once]`: publishes committed outbox messages to BullMQ on Valkey. */
async function main(): Promise<void> {
  const cfg = loadConfig();
  if (!cfg.databaseUrl) throw new Error('DATABASE_URL is not set');
  const sql = createSql(cfg.databaseUrl, 2);
  const publisher = new BullMqPublisher({ url: cfg.valkeyUrl });
  const relay = new OutboxRelay(sql, publisher);
  const once = process.argv.includes('--once');
  try {
    do {
      const r = await relay.runOnce();
      if (r.published || r.failed) console.log(JSON.stringify({ msg: 'outbox relay', ...r }));
      if (!once) await new Promise((res) => setTimeout(res, 1000));
    } while (!once);
  } finally {
    await publisher.close();
    await sql.end();
  }
}
void main();
