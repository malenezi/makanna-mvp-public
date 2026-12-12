import { Inject, Logger } from '@nestjs/common';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../../integration-ports';
import { AiJobsService } from '../../matching';
import { derivedArtifactKeys } from '../domain/cv';

interface PendingRow {
  id: string;
  object_key: string;
  upload_expires_at: Date;
  erasure_attempts: number;
  retention_hold_reason: string | null;
}

export interface ErasureOutcome {
  erased: number;
  retained: number;
  pending: number;
}

/**
 * CV erasure after withdrawal of the `cv_processing` consent (proposed product policy, 11 Dec 2026,
 * pending legal validation at Gate 1).
 *
 * The withdrawal transaction itself (migration 0014) already moved the documents to `erasure_pending`,
 * removed CV-derived skill data and dropped cached CV responses, so access and processing stop at once.
 * This service finishes the job: deletes the stored file and every derived artifact, cancels open AI jobs,
 * and records `erased`. Each document is handled in its own transaction and is idempotent: running it
 * again after a success changes nothing, and after a failure it retries. A failure leaves the document
 * `erasure_pending` (still restricted) with an attempt count and a stable error code; `sweep()` retries.
 * A documented legal retention obligation stops deletion and records `retained`. Audit entries carry ids,
 * counts and codes only, never CV content.
 */
export class CvErasureService {
  private readonly log = new Logger(CvErasureService.name);

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(OBJECT_STORAGE_PORT) private readonly storage: ObjectStoragePort,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
  ) {}

  /** Jobs act for the owner: `system` plus the owner's id (the person policy keeps writes on the owner). */
  private asJob<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, { userId, role: 'system', establishmentId: null }, fn);
  }

  /** Finishes every pending erasure for one person. Safe to call any number of times. */
  async eraseFor(userId: string, now: Date = new Date()): Promise<ErasureOutcome> {
    const pending = await this.asJob(
      userId,
      (tx) =>
        tx<
          PendingRow[]
        >`SELECT id, object_key, upload_expires_at, erasure_attempts, retention_hold_reason
        FROM core.cv_documents WHERE user_id = ${userId} AND status = 'erasure_pending'
        ORDER BY created_at`,
    );
    const out: ErasureOutcome = { erased: 0, retained: 0, pending: 0 };
    for (const d of pending) out[await this.eraseOne(userId, d, now)] += 1;
    return out;
  }

  /** Retries every person with a pending erasure (run on a schedule and at start-up). */
  async sweep(now: Date = new Date()): Promise<ErasureOutcome> {
    const users = await withContext(
      this.sql,
      { userId: null, role: 'system', establishmentId: null },
      (tx) => tx<{ user_id: string }[]>`SELECT DISTINCT user_id FROM core.cv_documents
        WHERE status = 'erasure_pending'`,
    );
    const total: ErasureOutcome = { erased: 0, retained: 0, pending: 0 };
    for (const u of users) {
      const r = await this.eraseFor(u.user_id, now);
      total.erased += r.erased;
      total.retained += r.retained;
      total.pending += r.pending;
    }
    return total;
  }

  private async eraseOne(userId: string, d: PendingRow, now: Date): Promise<keyof ErasureOutcome> {
    // Processing stops first, whatever happens next: queued or dispatched AI jobs are cancelled, so a
    // late result is refused (409) and nothing new is derived from the file.
    await this.asJob(userId, (tx) =>
      this.jobs.cancelForSubject(tx, 'cv_document', d.id, 'CONSENT_WITHDRAWN'),
    );
    if (d.retention_hold_reason) {
      await this.asJob(userId, async (tx) => {
        const [u] = await tx`UPDATE core.cv_documents SET status = 'retained'
          WHERE id = ${d.id} AND status = 'erasure_pending' RETURNING id`;
        if (u)
          await this.write(tx, userId, d.id, 'cv.erasure_withheld', {
            reason: d.retention_hold_reason,
          });
      });
      return 'retained';
    }
    const keys = [d.object_key, ...derivedArtifactKeys(d.id)];
    try {
      for (const k of keys) await this.storage.delete(k);
    } catch {
      await this.asJob(userId, async (tx) => {
        await tx`UPDATE core.cv_documents SET erasure_attempts = erasure_attempts + 1,
          erasure_last_error = 'STORAGE_UNAVAILABLE' WHERE id = ${d.id} AND status = 'erasure_pending'`;
        await this.write(tx, userId, d.id, 'cv.erasure_retry_scheduled', {
          attempt: d.erasure_attempts + 1,
          error: 'STORAGE_UNAVAILABLE',
        });
      });
      this.log.warn({ msg: 'cv erasure will retry', documentId: d.id });
      return 'pending';
    }
    // A signed upload URL issued before the withdrawal could still deliver a file until it expires: keep
    // the document pending (restricted) and delete again after the window closes.
    if (d.upload_expires_at > now) {
      await this.asJob(userId, async (tx) => {
        await tx`UPDATE core.cv_documents SET erasure_last_error = 'UPLOAD_WINDOW_OPEN'
          WHERE id = ${d.id} AND status = 'erasure_pending'`;
      });
      return 'pending';
    }
    await this.asJob(userId, async (tx) => {
      const [row] = await tx<{ cancelled: number }[]>`SELECT count(*)::int AS cancelled
        FROM core.ai_jobs WHERE subject_type = 'cv_document' AND subject_id = ${d.id}
          AND status = 'cancelled' AND error_code = 'CONSENT_WITHDRAWN'`;
      const [u] = await tx`UPDATE core.cv_documents SET status = 'erased', erased_at = now(),
          erasure_last_error = NULL, stored_bytes = NULL, status_reason = NULL
        WHERE id = ${d.id} AND status = 'erasure_pending' RETURNING id`;
      if (!u) return; // finished by a concurrent run
      await this.write(tx, userId, d.id, 'cv.erased', {
        artifactsDeleted: keys.length,
        aiJobsCancelled: row?.cancelled ?? 0,
        attempts: d.erasure_attempts + 1,
      });
      await addToOutbox(tx, { topic: 'cv.erased', payload: { documentId: d.id, userId } });
    });
    return 'erased';
  }

  private write(
    tx: Tx,
    userId: string,
    documentId: string,
    action: string,
    payload: Record<string, unknown>,
  ) {
    return this.audit.write(tx, {
      actor: { id: null, role: 'system' },
      action,
      entity: { type: 'cv_document', id: documentId },
      payload: { ...payload, onBehalfOf: userId, policy: 'proposed-cv-erasure-on-withdrawal-v1' },
    });
  }
}
