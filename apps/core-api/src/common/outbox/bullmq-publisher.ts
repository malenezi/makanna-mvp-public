import { Queue } from 'bullmq';
import type { OutboxMessage, Publisher } from './outbox';

/** Publishes each outbox message to the BullMQ queue named after its topic; the job id is the message id. */
export class BullMqPublisher implements Publisher {
  private readonly queues = new Map<string, Queue>();
  constructor(private readonly connection: { url: string }) {}

  private queue(topic: string): Queue {
    let q = this.queues.get(topic);
    if (!q) {
      const u = new URL(this.connection.url);
      q = new Queue(topic.replace(/\./g, '-'), {
        connection: { host: u.hostname, port: Number(u.port || 6379), maxRetriesPerRequest: null },
      });
      this.queues.set(topic, q);
    }
    return q;
  }

  async publish(m: OutboxMessage): Promise<void> {
    // jobId dedupes a repeated publish while the job is still in the queue.
    await this.queue(m.topic).add(
      m.topic,
      { messageId: m.id, ...m.payload },
      { jobId: m.id, removeOnComplete: 1000 },
    );
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
  }
}

export class MemoryPublisher implements Publisher {
  readonly published: OutboxMessage[] = [];
  failNext = 0;
  async publish(m: OutboxMessage): Promise<void> {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new Error('publisher unavailable');
    }
    this.published.push(m);
  }
}

export type TopicHandler = (m: OutboxMessage) => Promise<void>;

/**
 * Runs topic handlers in this process instead of a queue (T-06-02 worker). A handler that throws leaves the
 * message unpublished, so the relay retries it with backoff. Topics without a handler go to `fallback`
 * when one is given (for example BullMQ), otherwise they are acknowledged: no consumer exists for them yet.
 * Handlers must be idempotent; delivery is at least once.
 */
export class InProcessPublisher implements Publisher {
  constructor(
    private readonly handlers: Record<string, TopicHandler>,
    private readonly fallback?: Publisher,
  ) {}

  async publish(m: OutboxMessage): Promise<void> {
    const h = this.handlers[m.topic];
    if (h) return h(m);
    if (this.fallback) return this.fallback.publish(m);
  }
}
