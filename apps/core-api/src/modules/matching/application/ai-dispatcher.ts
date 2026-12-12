import { Inject } from '@nestjs/common';
import { SQL, type Sql } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { loadConfig } from '../../../config';
import type { AiJobType } from '../domain/ai-job';
import { AiJobsService } from './ai-jobs.service';
import { AiServiceClient } from './ai-service.client';

const SYSTEM = { userId: null, role: 'system', establishmentId: null } as const;

/** Thrown so the outbox relay retries the message later with backoff. Carries no payload. */
export class DispatchError extends Error {}

/**
 * Sends queued AI jobs to the AI service (T-05-01, T-06-02), on `ai_job.requested`. The payload holds ids
 * only: the AI service fetches what it needs through signed internal calls that re-check consent. A job
 * that is no longer queued or dispatched (cancelled after a withdrawal, already finished) is not sent.
 */
export class AiDispatcher {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
  ) {}

  private client(): AiServiceClient {
    const { baseUrl, serviceSecret } = loadConfig().ai;
    if (!baseUrl || !serviceSecret) throw new DispatchError('AI service not configured');
    return new AiServiceClient({ baseUrl, secret: serviceSecret });
  }

  async dispatch(jobId: string): Promise<'sent' | 'skipped'> {
    const [j] = await withContext(
      this.sql,
      SYSTEM,
      (tx) => tx<{ type: AiJobType; status: string; subject_type: string; subject_id: string }[]>`
        SELECT type, status, subject_type, subject_id FROM core.ai_jobs WHERE id = ${jobId}`,
    );
    if (!j || (j.status !== 'queued' && j.status !== 'dispatched')) return 'skipped';
    const payload: Record<string, unknown> =
      j.type === 'process_cv' ? { documentId: j.subject_id } : { subjectId: j.subject_id };
    // Mark first: the AI service may answer (and post its result) before submit returns, and a result is
    // accepted only for a dispatched job. A failed submit leaves it dispatched and the relay retries; the
    // job id is the Idempotency-Key, so a retry never runs the job twice.
    await this.jobs.markDispatched(jobId);
    let res: { status: number };
    try {
      res = await this.client().submit(j.type, jobId, payload);
    } catch {
      throw new DispatchError('AI service unreachable');
    }
    if (res.status !== 202 && res.status !== 200)
      throw new DispatchError(`AI service ${res.status}`);
    return 'sent';
  }
}
