import { HttpStatus, Inject } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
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
import { ReferenceService } from '../../reference-data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_CTX = { userId: null, role: 'system', establishmentId: null } as const;
const SYSTEM = { id: null, role: 'system' } as const;

const refused = () =>
  new AppError(
    'EMBEDDING_NOT_ALLOWED',
    HttpStatus.CONFLICT,
    'This vacancy may not be embedded now',
  );

/**
 * M04 side of vacancy embeddings (T-05-07, A04). Only a published vacancy whose classification and
 * skills the employer confirmed is embedded (BR-06): its confirmed occupation, its skills (required
 * and preferred) and its title, which the AI service masks. `request` runs on
 * `vacancy.ready_for_matching`; a change that clears the confirmation or closes the vacancy makes the
 * input disappear, so a late vector is refused; `vacancy.closed` deletes the vectors (`purge`).
 */
export class VacancyEmbeddingService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, SYSTEM_CTX, fn);
  }

  private async input(tx: Tx, vacancyId: string) {
    const [v] = await tx<
      {
        id: string;
        establishment_id: string;
        title: string;
        status: string;
        confirmed_at: Date | null;
      }[]
    >`SELECT id, establishment_id, title, status, confirmed_at FROM core.vacancies
      WHERE id = ${vacancyId} FOR UPDATE`;
    if (!v || v.status !== 'published' || !v.confirmed_at) return null;
    const [c] = await tx<{ occupation_code: string | null }[]>`
      SELECT occupation_code FROM core.vacancy_classifications WHERE vacancy_id = ${vacancyId}`;
    const codes = await tx<{ skill_code: string }[]>`
      SELECT skill_code FROM core.vacancy_skills WHERE vacancy_id = ${vacancyId}`;
    const [skills, occupations] = await Promise.all([
      this.reference.byCodes(
        tx,
        'skills',
        codes.map((x) => x.skill_code),
      ),
      c?.occupation_code
        ? this.reference.byCodes(tx, 'occupations', [c.occupation_code])
        : Promise.resolve([]),
    ]);
    if (skills.length === 0 && occupations.length === 0) return null;
    const segments: EmbeddingSegment[] = [
      ...occupations.map((o) => ({
        kind: 'occupation' as const,
        ar: o.nameAr,
        en: o.nameEn ?? '',
      })),
      ...skills.map((s) => ({ kind: 'skill' as const, ar: s.nameAr, en: s.nameEn ?? '' })),
      { kind: 'title', ar: v.title, en: '' },
    ];
    const input: EmbeddingInput = {
      subjectType: 'vacancy',
      subjectId: v.id,
      inputHash: embeddingInputHash(segments),
      segments,
    };
    return { v, input };
  }

  private async vacancyOfJob(tx: Tx, jobId: string): Promise<string> {
    if (!UUID.test(jobId)) throw notFound();
    const [job] = await tx<{ type: string; status: string; subject_id: string }[]>`
      SELECT type, status, subject_id FROM core.ai_jobs WHERE id = ${jobId}`;
    if (!job || job.type !== 'embed_vacancy') throw notFound();
    if (job.status !== 'dispatched' && job.status !== 'queued') throw refused();
    return job.subject_id;
  }

  /** On `vacancy.ready_for_matching`. Returns the job id, or null when not embeddable. */
  async request(vacancyId: string): Promise<string | null> {
    return this.system(async (tx) => {
      const found = await this.input(tx, vacancyId);
      if (!found) return null;
      await this.jobs.cancelForSubject(tx, 'vacancy', vacancyId, 'SUPERSEDED', ['embed_vacancy']);
      const jobId = await this.jobs.create(tx, {
        type: 'embed_vacancy',
        subjectType: 'vacancy',
        subjectId: vacancyId,
        establishmentId: found.v.establishment_id,
      });
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'vacancy.embedding_requested',
        entity: { type: 'vacancy', id: vacancyId },
        establishmentId: found.v.establishment_id,
        payload: { jobId, segments: found.input.segments.length },
      });
      return jobId;
    });
  }

  async releaseInput(jobId: string): Promise<EmbeddingInput> {
    return this.system(async (tx) => {
      const found = await this.input(tx, await this.vacancyOfJob(tx, jobId));
      if (!found) throw refused();
      return found.input;
    });
  }

  async store(jobId: string, body: unknown) {
    return this.system(async (tx) => {
      const found = await this.input(tx, await this.vacancyOfJob(tx, jobId));
      if (!found) throw refused();
      const problems = validateEmbedding(body, found.input.inputHash);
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
      const { v } = found;
      await tx`INSERT INTO core.vacancy_embeddings (vacancy_id, establishment_id, model, model_version,
          provider, input_format, input_hash, embedding, job_id)
        VALUES (${v.id}, ${v.establishment_id}, ${b.model}, ${b.modelVersion}, ${b.provider},
          ${b.inputFormat}, ${found.input.inputHash}, ${vectorLiteral(b.vector)}::vector, ${jobId})
        ON CONFLICT (vacancy_id, model, model_version) DO UPDATE SET provider = EXCLUDED.provider,
          input_format = EXCLUDED.input_format, input_hash = EXCLUDED.input_hash,
          embedding = EXCLUDED.embedding, job_id = EXCLUDED.job_id, created_at = now()`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'vacancy.embedding_stored',
        entity: { type: 'vacancy', id: v.id },
        establishmentId: v.establishment_id,
        modelVersion: `${b.provider}:${b.model}@${b.modelVersion};input=${b.inputFormat};masking=${b.maskingVersion}`,
        payload: { jobId, model: b.model, modelVersion: b.modelVersion },
      });
      // M06 starts a match run from this event (T-05-08).
      await addToOutbox(tx, {
        topic: 'vacancy.embedding_stored',
        payload: { vacancyId: v.id, model: b.model, modelVersion: b.modelVersion },
      });
      return { stored: true };
    });
  }

  /**
   * What the matcher may know about a vacancy (T-05-08), inside the caller's `system` transaction:
   * null unless it is published and confirmed and its newest vector was made from its current input.
   * Only allow-listed fields: skills by importance, the experience range, the qualification level,
   * the city (for the logged location check) and the languages. No title, no description.
   */
  async matchSource(tx: Tx, vacancyId: string) {
    const found = await this.input(tx, vacancyId);
    if (!found) return null;
    const [e] = await tx<{ model: string; model_version: string; embedding: string }[]>`
      SELECT model, model_version, embedding::text AS embedding FROM core.vacancy_embeddings
      WHERE vacancy_id = ${vacancyId} AND input_hash = ${found.input.inputHash}
      ORDER BY created_at DESC LIMIT 1`;
    if (!e) return null;
    const [v] = await tx<
      {
        city: string | null;
        experience_min: number | null;
        experience_max: number | null;
        qualification_level: string | null;
        languages: { code: string; level: string }[];
        version: number;
      }[]
    >`SELECT city, experience_min, experience_max, qualification_level, languages, version
      FROM core.vacancies WHERE id = ${vacancyId}`;
    const skills = await tx<{ skill_code: string; importance: 'required' | 'preferred' }[]>`
      SELECT skill_code, importance FROM core.vacancy_skills WHERE vacancy_id = ${vacancyId}
      ORDER BY skill_code`;
    return {
      vacancyId,
      establishmentId: found.v.establishment_id,
      version: v!.version,
      required: skills.filter((x) => x.importance === 'required').map((x) => x.skill_code),
      preferred: skills.filter((x) => x.importance === 'preferred').map((x) => x.skill_code),
      city: v!.city,
      experienceMin: v!.experience_min,
      experienceMax: v!.experience_max,
      qualificationLevel: v!.qualification_level,
      languages: v!.languages,
      embedding: { model: e.model, modelVersion: e.model_version, vector: e.embedding },
    };
  }

  /** On `ai_job.completed` for a failed job. */
  async applyResult(jobId: string): Promise<void> {
    await this.system(async (tx) => {
      const [job] = await tx<
        {
          type: string;
          status: string;
          subject_id: string;
          context_establishment_id: string | null;
          error_code: string | null;
        }[]
      >`SELECT type, status, subject_id, context_establishment_id, error_code FROM core.ai_jobs
        WHERE id = ${jobId}`;
      if (!job || job.type !== 'embed_vacancy' || job.status !== 'failed') return;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'vacancy.embedding_failed',
        entity: { type: 'vacancy', id: job.subject_id },
        establishmentId: job.context_establishment_id ?? undefined,
        payload: { jobId, errorCode: job.error_code ?? 'JOB_FAILED' },
      });
    });
  }

  /** On `vacancy.closed`: deletes the vacancy's vectors and cancels open embedding jobs. Idempotent. */
  async purge(vacancyId: string): Promise<number> {
    return this.system(async (tx) => {
      const [v] = await tx<{ establishment_id: string; status: string }[]>`
        SELECT establishment_id, status FROM core.vacancies WHERE id = ${vacancyId}`;
      if (!v || v.status !== 'closed') return 0;
      const cancelled = await this.jobs.cancelForSubject(tx, 'vacancy', vacancyId, 'PURGED', [
        'embed_vacancy',
      ]);
      const rows = await tx<{ model: string }[]>`
        DELETE FROM core.vacancy_embeddings WHERE vacancy_id = ${vacancyId} RETURNING model`;
      if (rows.length || cancelled)
        await this.audit.write(tx, {
          actor: SYSTEM,
          action: 'vacancy.embeddings_purged',
          entity: { type: 'vacancy', id: vacancyId },
          establishmentId: v.establishment_id,
          payload: { reason: 'closed', vectors: rows.length, jobsCancelled: cancelled },
        });
      return rows.length;
    });
  }
}
