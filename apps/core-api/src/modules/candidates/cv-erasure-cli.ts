import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { CvErasureService } from './application/cv-erasure.service';

/**
 * `pnpm cv-erasure:sweep`: retries every pending CV erasure (failed deletions and closed upload windows).
 * Scheduled every few minutes in each environment (staging runbook, T-11-07); safe to run at any time.
 */
async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const r = await app.get(CvErasureService).sweep();
    console.log(JSON.stringify({ msg: 'cv erasure sweep', ...r }));
  } finally {
    await app.close();
  }
}
void main();
