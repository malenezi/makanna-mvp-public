import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { InProcessPublisher } from './common/outbox/bullmq-publisher';
import { OutboxRelay } from './common/outbox/outbox';
import { SQL, type Sql } from './db/database';
import { CvProcessingService } from './modules/candidates';
import { SkillEmbeddingService } from './modules/matching';
import { workerHandlers } from './worker-handlers';

const RETRY_EVERY_MS = 60_000;

/**
 * `pnpm worker [--once]`: the background worker (T-06-02). Relays committed outbox messages to in-process
 * handlers: a verified CV upload starts processing, a requested AI job is sent to the AI service, and a
 * finished CV job updates the document. Every minute it retries CV processing that failed for a retryable
 * reason. Run one worker or the BullMQ relay (`outbox:relay`), not both. Logs carry ids and counts only.
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const cv = app.get(CvProcessingService);
  const publisher = new InProcessPublisher(workerHandlers(app));
  const relay = new OutboxRelay(app.get<Sql>(SQL), publisher);
  // Skill vectors for a version published before T-05-07, or whose job was lost.
  await app.get(SkillEmbeddingService).ensureCurrent();
  const once = process.argv.includes('--once');
  let lastRetry = 0;
  let stop = false;
  process.on('SIGTERM', () => (stop = true));
  process.on('SIGINT', () => (stop = true));
  try {
    do {
      const r = await relay.runOnce();
      if (r.published || r.failed) console.log(JSON.stringify({ msg: 'worker relay', ...r }));
      if (Date.now() - lastRetry >= RETRY_EVERY_MS) {
        lastRetry = Date.now();
        await cv.retryStalled();
      }
      if (!once) await new Promise((res) => setTimeout(res, 500));
    } while (!once && !stop);
  } finally {
    await app.close();
  }
}
void main();
