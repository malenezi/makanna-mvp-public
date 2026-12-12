import { describe, expect, it } from 'vitest';
import { InProcessPublisher, MemoryPublisher } from '../src/common/outbox/bullmq-publisher';
import type { OutboxMessage } from '../src/common/outbox/outbox';

const msg = (topic: string): OutboxMessage => ({
  id: 'm1',
  topic,
  payload: {},
  establishmentId: null,
  attempts: 0,
});

describe('in-process outbox handlers (T-06-02 worker)', () => {
  it('runs the topic handler, falls back for other topics, acknowledges the rest', async () => {
    const seen: string[] = [];
    const fallback = new MemoryPublisher();
    const p = new InProcessPublisher(
      { 'cv.uploaded': async (m) => void seen.push(m.topic) },
      fallback,
    );
    await p.publish(msg('cv.uploaded'));
    await p.publish(msg('vacancy.published'));
    expect(seen).toEqual(['cv.uploaded']);
    expect(fallback.published.map((m) => m.topic)).toEqual(['vacancy.published']);
    await expect(new InProcessPublisher({}).publish(msg('x.y'))).resolves.toBeUndefined();
  });

  it('a failing handler fails the publish, so the relay retries the message', async () => {
    const p = new InProcessPublisher({
      'ai_job.requested': async () => {
        throw new Error('AI service unreachable');
      },
    });
    await expect(p.publish(msg('ai_job.requested'))).rejects.toThrow('AI service unreachable');
  });
});
