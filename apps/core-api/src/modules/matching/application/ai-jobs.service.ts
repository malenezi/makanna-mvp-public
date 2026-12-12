import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { conflict, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import {
  type AiJobResult,
  type AiJobStatus,
  type AiJobType,
  acceptance,
  isCostLimit,
  validateResult,
} from '../domain/ai-job';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM = { userId: null, role: 'system', establishmentId: null } as const;

export interface NewAiJob {
  type: AiJobType;
  subjectType: 'cv_document' | 'vacancy' | 'candidate' | 'taxonomy_version';
  subjectId: string;
  establishmentId?: string | null;
  userId?: string | null;
}

/**
 * M06 side of the AI job model (T-05-01). `create` records a job and announces it on the outbox
 * (`ai_job.requested`); a relay handler dispatches it to the AI service. `acceptResult` takes the signed
 * callback: validated, idempotent, audited with the model versions, and announced as `ai_job.completed`
 * for the consuming module (CV processing, match runs). Nothing here interprets the result.
 */
export class AiJobsService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
  ) {}

  /** Inside the caller's transaction, which must run with the `system` role. */
  async create(tx: Tx, job: NewAiJob): Promise<string> {
    const [r] = await tx<{ id: string }[]>`INSERT INTO core.ai_jobs
        (type, subject_type, subject_id, context_establishment_id, user_id)
      VALUES (${job.type}, ${job.subjectType}, ${job.subjectId}, ${job.establishmentId ?? null},
        ${job.userId ?? null})
      RETURNING id`;
    await addToOutbox(tx, {
      topic: 'ai_job.requested',
      payload: {
        jobId: r!.id,
        type: job.type,
        subjectType: job.subjectType,
        subjectId: job.subjectId,
      },
    });
    return r!.id;
  }

  /**
   * Cancels every open job about a subject, inside the caller's `system` transaction (for example CV
   * erasure after a consent withdrawal). A late result for a cancelled job is refused (409). Returns the
   * number of jobs cancelled. `types` limits it to those job types (a vacancy has extraction and
   * embedding jobs that must not cancel each other).
   */
  async cancelForSubject(
    tx: Tx,
    subjectType: NewAiJob['subjectType'],
    subjectId: string,
    reason: string,
    types?: readonly AiJobType[],
  ): Promise<number> {
    const rows = await tx<{ id: string }[]>`UPDATE core.ai_jobs
      SET status = 'cancelled', error_code = ${reason}, completed_at = now()
      WHERE subject_type = ${subjectType} AND subject_id = ${subjectId}
        AND status IN ('queued', 'dispatched')
        ${types ? tx`AND type = ANY(${types as string[]})` : tx``}
      RETURNING id`;
    return rows.length;
  }

  async markDispatched(jobId: string): Promise<void> {
    await withContext(this.sql, SYSTEM, async (tx) => {
      await tx`UPDATE core.ai_jobs SET status = 'dispatched', attempts = attempts + 1,
        dispatched_at = now() WHERE id = ${jobId} AND status IN ('queued', 'dispatched')`;
    });
  }

  async acceptResult(jobId: string, body: unknown, rawBody: Buffer) {
    if (!UUID.test(jobId)) throw notFound();
    const problems = validateResult(jobId, body);
    if (problems.length) throw validationFailed(problems.join('; '));
    const r = body as AiJobResult;
    const hash = createHash('sha256').update(rawBody).digest('hex');
    return withContext(this.sql, SYSTEM, async (tx) => {
      const [job] = await tx<
        {
          type: AiJobType;
          status: AiJobStatus;
          result_hash: string | null;
          subject_type: string;
          subject_id: string;
          context_establishment_id: string | null;
        }[]
      >`SELECT type, status, result_hash, subject_type, subject_id, context_establishment_id
        FROM core.ai_jobs WHERE id = ${jobId} FOR UPDATE`;
      if (!job) throw notFound();
      if (job.type !== r.type) throw validationFailed('type does not match the job');
      const verdict = acceptance(job.status, job.result_hash, hash);
      if (verdict === 'repeat') return { jobId, status: job.status, repeated: true };
      if (verdict === 'conflict') throw conflict(`Job is ${job.status}`);
      await tx`UPDATE core.ai_jobs SET status = ${r.status}, result_hash = ${hash},
          result = ${r.result ? tx.json(r.result as never) : null}, error_code = ${r.errorCode ?? null},
          versions = ${tx.json(r.versions)}, completed_at = now()
        WHERE id = ${jobId}`;
      await this.audit.write(tx, {
        actor: { id: null, role: 'system' },
        action: `ai_job.${r.status}`,
        entity: { type: 'ai_job', id: jobId },
        establishmentId: job.context_establishment_id,
        modelVersion: modelVersionOf(r.versions),
        payload: {
          type: r.type,
          subjectType: job.subject_type,
          versions: r.versions,
          ...(r.errorCode ? { errorCode: r.errorCode } : {}),
        },
      });
      if (r.status === 'failed' && isCostLimit(r.errorCode)) {
        // Operator alert (privacy gap 6): codes and versions only, no subject id or content.
        await this.audit.write(tx, {
          actor: { id: null, role: 'system' },
          action: 'ai_cost.limit_reached',
          entity: { type: 'ai_job', id: jobId },
          establishmentId: job.context_establishment_id,
          modelVersion: modelVersionOf(r.versions),
          payload: { type: r.type, errorCode: r.errorCode },
        });
        await addToOutbox(tx, {
          topic: 'ai.cost_limit_reached',
          payload: { jobId, type: r.type, errorCode: r.errorCode },
        });
      }
      await addToOutbox(tx, {
        topic: 'ai_job.completed',
        payload: {
          jobId,
          type: r.type,
          status: r.status,
          subjectType: job.subject_type,
          subjectId: job.subject_id,
        },
      });
      return { jobId, status: r.status, repeated: false };
    });
  }
}

/** One string for the audit column: the versions in key order (for example `embedding=…;extractor=…`). */
export function modelVersionOf(versions: Record<string, string>): string {
  return Object.keys(versions)
    .sort()
    .map((k) => `${k}=${versions[k]}`)
    .join(';')
    .slice(0, 500);
}
