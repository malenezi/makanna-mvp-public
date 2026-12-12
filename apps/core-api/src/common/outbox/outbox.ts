import type { Queryable, Sql, Tx } from '../../db/database';

/** Domain event written in the same transaction as the state change (ADR-007). Identifiers only, no PII. */
export interface OutboxEvent {
  topic: string;
  payload: Record<string, unknown>;
  establishmentId?: string | null;
}

export interface OutboxMessage extends OutboxEvent {
  id: string;
  attempts: number;
}

export const TOPIC = /^[a-z][a-z_]*(\.[a-z][a-z_]*)+$/;

export async function addToOutbox(tx: Queryable, e: OutboxEvent): Promise<string> {
  if (!TOPIC.test(e.topic)) throw new Error(`invalid topic ${e.topic}`);
  const [row] = await tx<
    { id: string }[]
  >`INSERT INTO outbox.messages (topic, payload, establishment_id)
    VALUES (${e.topic}, ${tx.json(e.payload as Parameters<Queryable['json']>[0])}, ${e.establishmentId ?? null})
    RETURNING id`;
  return row!.id;
}

/** Where the relay publishes. BullMQ on Valkey in deployments; in memory for tests. */
export interface Publisher {
  publish(m: OutboxMessage): Promise<void>;
}

export interface RelayResult {
  published: number;
  failed: number;
}

/**
 * Publishes committed messages in order. Rows are claimed with SKIP LOCKED so several relays can run.
 * Delivery is at least once: a crash after publishing and before marking repeats the message, which
 * consumers absorb with `processOnce` (exactly-once effect).
 */
export class OutboxRelay {
  constructor(
    private readonly sql: Sql,
    private readonly publisher: Publisher,
    private readonly batch = 50,
    private readonly maxBackoffSeconds = 300,
  ) {}

  async runOnce(): Promise<RelayResult> {
    let published = 0;
    let failed = 0;
    await this.sql.begin(async (tx) => {
      const rows = await tx<
        {
          id: string;
          topic: string;
          payload: Record<string, unknown>;
          establishment_id: string | null;
          attempts: number;
        }[]
      >`SELECT id, topic, payload, establishment_id, attempts FROM outbox.messages
        WHERE published_at IS NULL AND available_at <= now()
        ORDER BY created_at, id LIMIT ${this.batch} FOR UPDATE SKIP LOCKED`;
      for (const r of rows) {
        try {
          await this.publisher.publish({
            id: r.id,
            topic: r.topic,
            payload: r.payload,
            establishmentId: r.establishment_id,
            attempts: r.attempts,
          });
          await tx`UPDATE outbox.messages SET published_at = now(), attempts = attempts + 1, last_error = NULL WHERE id = ${r.id}`;
          published += 1;
        } catch (err) {
          const delay = Math.min(this.maxBackoffSeconds, 2 ** Math.min(r.attempts, 8));
          await tx`UPDATE outbox.messages SET attempts = attempts + 1,
            last_error = ${String((err as Error).message).slice(0, 200)},
            available_at = now() + make_interval(secs => ${delay}) WHERE id = ${r.id}`;
          failed += 1;
        }
      }
    });
    return { published, failed };
  }
}

/**
 * Applies a message's effect at most once per consumer: the marker row and the effect commit together.
 * Returns false when the message was already processed.
 */
export async function processOnce(
  tx: Tx,
  consumer: string,
  messageId: string,
  effect: () => Promise<void>,
): Promise<boolean> {
  const r =
    await tx`INSERT INTO outbox.processed (consumer, message_id) VALUES (${consumer}, ${messageId})
    ON CONFLICT DO NOTHING`;
  if (r.count === 0) return false;
  await effect();
  return true;
}
