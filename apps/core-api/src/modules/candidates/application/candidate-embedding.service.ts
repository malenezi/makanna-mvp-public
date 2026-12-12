import { HttpStatus, Inject } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import {
  AiJobsService,
  type EmbeddingInput,
  type EmbeddingSegment,
  embeddingInputHash,
  validateEmbedding,
  vectorLiteral,
} from '../../matching';
import { ConsentService } from '../../privacy';
import { ReferenceService } from '../../reference-data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM = { id: null, role: 'system' } as const;

const refused = () =>
  new AppError(
    'EMBEDDING_NOT_ALLOWED',
    HttpStatus.CONFLICT,
    'This profile may not be embedded now',
  );

/**
 * M03 side of profile embeddings (T-05-07, A04). A seeker's vector exists only while matching consent
 * is granted and the skill list is confirmed (BR-05, J-SK-1 step 8):
 *
 * - `request` on `candidate.skills_changed` or a `matching` grant: one `embed_profile` job, earlier
 *   open ones cancelled;
 * - `releaseInput` (signed GET): the Arabic and English labels of the confirmed skills, and the hash
 *   of that input; refused without consent or confirmation;
 * - `store` (signed PUT): refused if consent was withdrawn or the skills changed since the release;
 * - `purge` on a `matching` withdrawal (and for data-subject erasure): open jobs cancelled, every
 *   vector deleted, audited with the count.
 *
 * Inputs are reference-data labels only: no CV text, no profile free text, no identifier. Audit
 * entries carry ids, counts and model versions, never vectors.
 */
export class CandidateEmbeddingService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  /** Jobs act as `system` with the owner's id: the person policy keeps every write on that person. */
  private asOwner<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, { userId, role: 'system', establishmentId: null }, fn);
  }

  private async ownerOfJob(jobId: string): Promise<string> {
    if (!UUID.test(jobId)) throw notFound();
    const [job] = await withContext(
      this.sql,
      { userId: null, role: 'system', establishmentId: null },
      (tx) => tx<{ type: string; status: string; user_id: string | null; subject_id: string }[]>`
        SELECT type, status, user_id, subject_id FROM core.ai_jobs WHERE id = ${jobId}`,
    );
    if (!job || job.type !== 'embed_profile' || !job.user_id) throw notFound();
    if (job.subject_id !== job.user_id) throw notFound();
    if (job.status !== 'dispatched' && job.status !== 'queued') throw refused();
    return job.user_id;
  }

  /** The current input, or null when the profile may not be embedded (no consent, not confirmed). */
  private async input(tx: Tx, userId: string): Promise<EmbeddingInput | null> {
    if (!(await this.consents.isGranted(tx, userId, 'matching'))) return null;
    const [p] = await tx<{ skills_confirmed_at: Date | null }[]>`
      SELECT skills_confirmed_at FROM core.candidate_profiles WHERE user_id = ${userId} FOR UPDATE`;
    if (!p?.skills_confirmed_at) return null;
    const codes = await tx<{ skill_code: string }[]>`
      SELECT skill_code FROM core.candidate_skills WHERE user_id = ${userId}`;
    const labels = await this.reference.byCodes(
      tx,
      'skills',
      codes.map((c) => c.skill_code),
    );
    if (labels.length === 0) return null;
    const segments: EmbeddingSegment[] = labels.map((l) => ({
      kind: 'skill',
      ar: l.nameAr,
      en: l.nameEn ?? '',
    }));
    return {
      subjectType: 'candidate',
      subjectId: userId,
      inputHash: embeddingInputHash(segments),
      segments,
    };
  }

  /** On `candidate.skills_changed` or a `matching` grant. Returns the job id, or null when not allowed. */
  async request(userId: string): Promise<string | null> {
    return this.asOwner(userId, async (tx) => {
      const input = await this.input(tx, userId);
      if (!input) return null;
      await this.jobs.cancelForSubject(tx, 'candidate', userId, 'SUPERSEDED', ['embed_profile']);
      const jobId = await this.jobs.create(tx, {
        type: 'embed_profile',
        subjectType: 'candidate',
        subjectId: userId,
        userId,
      });
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'candidate.embedding_requested',
        entity: { type: 'candidate', id: userId },
        payload: { jobId, skills: input.segments.length },
      });
      return jobId;
    });
  }

  async releaseInput(jobId: string): Promise<EmbeddingInput> {
    const userId = await this.ownerOfJob(jobId);
    return this.asOwner(userId, async (tx) => {
      const input = await this.input(tx, userId);
      if (!input) throw refused();
      return input;
    });
  }

  async store(jobId: string, body: unknown) {
    const userId = await this.ownerOfJob(jobId);
    return this.asOwner(userId, async (tx) => {
      const input = await this.input(tx, userId);
      if (!input) throw refused();
      const problems = validateEmbedding(body, input.inputHash);
      if (problems.some((p) => p.startsWith('inputHash'))) throw refused();
      if (problems.length) throw validationFailed(problems.join('; '));
      const b = body as {
        model: string;
        modelVersion: string;
        provider: string;
        inputFormat: string;
        maskingVersion: string;
        vector: number[];
      };
      await tx`INSERT INTO core.candidate_embeddings
          (user_id, model, model_version, provider, input_format, input_hash, embedding, job_id)
        VALUES (${userId}, ${b.model}, ${b.modelVersion}, ${b.provider}, ${b.inputFormat},
          ${input.inputHash}, ${vectorLiteral(b.vector)}::vector, ${jobId})
        ON CONFLICT (user_id, model, model_version) DO UPDATE SET provider = EXCLUDED.provider,
          input_format = EXCLUDED.input_format, input_hash = EXCLUDED.input_hash,
          embedding = EXCLUDED.embedding, job_id = EXCLUDED.job_id, created_at = now()`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'candidate.embedding_stored',
        entity: { type: 'candidate', id: userId },
        modelVersion: `${b.provider}:${b.model}@${b.modelVersion};input=${b.inputFormat};masking=${b.maskingVersion}`,
        payload: {
          jobId,
          model: b.model,
          modelVersion: b.modelVersion,
          skills: input.segments.length,
        },
      });
      return { stored: true };
    });
  }

  /** On `ai_job.completed` for a failed job: recorded, nothing stored. */
  async applyResult(jobId: string): Promise<void> {
    const [job] = await withContext(
      this.sql,
      { userId: null, role: 'system', establishmentId: null },
      (tx) => tx<
        { type: string; status: string; user_id: string | null; error_code: string | null }[]
      >`
        SELECT type, status, user_id, error_code FROM core.ai_jobs WHERE id = ${jobId}`,
    );
    if (!job || job.type !== 'embed_profile' || !job.user_id || job.status !== 'failed') return;
    await this.asOwner(job.user_id, (tx) =>
      this.audit.write(tx, {
        actor: SYSTEM,
        action: 'candidate.embedding_failed',
        entity: { type: 'candidate', id: job.user_id! },
        payload: { jobId, errorCode: job.error_code ?? 'JOB_FAILED' },
      }),
    );
  }

  /**
   * Deletes every vector of a person and cancels open embedding jobs (C7.2). Idempotent; the audit
   * entry records how many vectors were removed and why.
   */
  async purge(userId: string, reason: 'consent_withdrawn' | 'erasure'): Promise<number> {
    return this.asOwner(userId, async (tx) => {
      const cancelled = await this.jobs.cancelForSubject(tx, 'candidate', userId, 'PURGED', [
        'embed_profile',
      ]);
      const rows = await tx<{ model: string }[]>`
        DELETE FROM core.candidate_embeddings WHERE user_id = ${userId} RETURNING model`;
      if (rows.length || cancelled)
        await this.audit.write(tx, {
          actor: SYSTEM,
          action: 'candidate.embeddings_purged',
          entity: { type: 'candidate', id: userId },
          payload: { reason, vectors: rows.length, jobsCancelled: cancelled },
        });
      return rows.length;
    });
  }
}
