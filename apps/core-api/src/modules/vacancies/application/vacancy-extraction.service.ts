import { HttpStatus, Inject } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { AiJobsService } from '../../matching';
import { ReferenceService } from '../../reference-data';
import {
  type VacancySuggestions,
  cleanVacancySuggestions,
  sourceHash,
  vacancySuggestionCounts,
  validateVacancySuggestions,
} from '../domain/vacancy-suggestions';
import { EDITABLE_VACANCY_STATUSES, type VacancyStatus } from '../domain/vacancy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM = { userId: null, role: 'system', establishmentId: null } as const;

interface ExtractionRow {
  vacancy_id: string;
  establishment_id: string;
  job_id: string;
  status: 'requested' | 'completed' | 'failed';
  source_hash: string;
  vacancy_version: number;
  suggestions: VacancySuggestions | null;
  taxonomy_version: string | null;
  error_code: string | null;
  requested_by: string;
  requested_at: Date;
  completed_at: Date | null;
}

interface VacancyText {
  id: string;
  establishment_id: string;
  title: string;
  description: string;
  status: VacancyStatus;
  version: number;
}

/** Stable, content-free refusal for the AI service: it must stop and report the job as failed. */
const refused = () =>
  new AppError('EXTRACTION_NOT_ALLOWED', HttpStatus.CONFLICT, 'This vacancy may not be read now');

export interface ExtractionActor {
  id: string;
  role: string;
}

/**
 * M04 side of vacancy extraction (T-05-06). Every step re-checks the vacancy inside a locked
 * transaction and fails closed:
 *
 * 1. `request` (employer, after the vacancy service checked visibility): creates the `extract_vacancy`
 *    job, records the hash of the title and description, and cancels an earlier open request.
 * 2. `releaseInput` (signed GET from the AI service): title, description and version, only for the
 *    vacancy's current job while the vacancy is editable and its text is unchanged.
 * 3. `storeSuggestions` (signed PUT): validated against the released text, cleaned against the
 *    published reference data (a taxonomy mismatch drops everything), stored; the first occupation
 *    becomes the classification card's `suggested_occupation_code` (never the confirmed occupation).
 * 4. `applyResult` (on `ai_job.completed`): completed or failed, with the error code.
 *
 * Audit entries carry ids, codes, counts and versions only; never the vacancy text or the contexts.
 */
export class VacancyExtractionService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, SYSTEM, fn);
  }

  private lockVacancy(tx: Tx, id: string) {
    return tx<VacancyText[]>`SELECT id, establishment_id, title, description, status, version
      FROM core.vacancies WHERE id = ${id} FOR UPDATE`;
  }

  private lockRow(tx: Tx, vacancyId: string) {
    return tx<ExtractionRow[]>`SELECT * FROM core.vacancy_extractions
      WHERE vacancy_id = ${vacancyId} FOR UPDATE`;
  }

  /** The current job's row and vacancy, or a refusal. */
  private async current(tx: Tx, jobId: string) {
    if (!UUID.test(jobId)) throw notFound();
    const [job] = await tx<{ type: string; status: string; subject_id: string }[]>`
      SELECT type, status, subject_id FROM core.ai_jobs WHERE id = ${jobId}`;
    if (!job || job.type !== 'extract_vacancy') throw notFound();
    if (job.status !== 'dispatched' && job.status !== 'queued') throw refused();
    const [v] = await this.lockVacancy(tx, job.subject_id);
    const [row] = await this.lockRow(tx, job.subject_id);
    if (!v || !row || row.job_id !== jobId || row.status !== 'requested') throw refused();
    if (!EDITABLE_VACANCY_STATUSES.includes(v.status)) throw refused();
    if (sourceHash(v.title, v.description) !== row.source_hash) throw refused();
    return { v, row };
  }

  /** Step 1. Returns the job id; repeats the open request when the text has not changed. */
  async request(vacancyId: string, actor: ExtractionActor) {
    return this.system(async (tx) => {
      const [v] = await this.lockVacancy(tx, vacancyId);
      if (!v) throw notFound();
      if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
        throw new AppError('CONFLICT', HttpStatus.CONFLICT, 'A closed vacancy cannot change');
      if (v.description.trim() === '')
        throw validationFailed('Write a description before asking for suggestions');
      const hash = sourceHash(v.title, v.description);
      const [row] = await this.lockRow(tx, vacancyId);
      if (row?.status === 'requested' && row.source_hash === hash)
        return { jobId: row.job_id, status: row.status, repeated: true };
      if (row?.status === 'requested')
        await this.jobs.cancelForSubject(tx, 'vacancy', vacancyId, 'SUPERSEDED', [
          'extract_vacancy',
        ]);
      const jobId = await this.jobs.create(tx, {
        type: 'extract_vacancy',
        subjectType: 'vacancy',
        subjectId: vacancyId,
        establishmentId: v.establishment_id,
        userId: actor.id,
      });
      await tx`INSERT INTO core.vacancy_extractions
          (vacancy_id, establishment_id, job_id, status, source_hash, vacancy_version, requested_by)
        VALUES (${vacancyId}, ${v.establishment_id}, ${jobId}, 'requested', ${hash}, ${v.version},
          ${actor.id})
        ON CONFLICT (vacancy_id) DO UPDATE SET job_id = EXCLUDED.job_id, status = 'requested',
          source_hash = EXCLUDED.source_hash, vacancy_version = EXCLUDED.vacancy_version,
          suggestions = NULL, taxonomy_version = NULL, error_code = NULL,
          requested_by = EXCLUDED.requested_by, requested_at = now(), completed_at = NULL`;
      await this.audit.write(tx, {
        actor,
        action: 'vacancy.extraction_requested',
        entity: { type: 'vacancy', id: vacancyId },
        establishmentId: v.establishment_id,
        payload: { jobId, vacancyVersion: v.version, superseded: row?.status === 'requested' },
      });
      return { jobId, status: 'requested' as const, repeated: false };
    });
  }

  /** Step 2. */
  async releaseInput(jobId: string) {
    return this.system(async (tx) => {
      const { v } = await this.current(tx, jobId);
      return { vacancyId: v.id, title: v.title, description: v.description, version: v.version };
    });
  }

  /** Step 3. */
  async storeSuggestions(jobId: string, body: unknown) {
    return this.system(async (tx) => {
      const { v, row } = await this.current(tx, jobId);
      const problems = validateVacancySuggestions(body, {
        title: v.title.length,
        description: v.description.length,
      });
      if (problems.length) throw validationFailed(problems.slice(0, 20).join('; '));
      const s = body as VacancySuggestions;
      if (s.vacancyVersion !== row.vacancy_version) throw refused();
      const published = await this.reference.currentVersion(tx);
      const mismatch = !published || published.code !== s.taxonomyVersion;
      let stored: VacancySuggestions;
      let unknownSkills = 0;
      let unknownOccupations = 0;
      if (mismatch) {
        // Codes from another taxonomy version mean nothing here: keep nothing, say why (fail closed).
        stored = { ...s, skills: [], occupations: [], limitations: [...s.limitations] };
        if (!stored.limitations.includes('no_occupation_signal'))
          stored.limitations.push('no_occupation_signal');
        unknownSkills = s.skills.length;
        unknownOccupations = s.occupations.length;
      } else {
        const [skills, occupations] = await Promise.all([
          this.reference.byCodes(
            tx,
            'skills',
            s.skills.map((x) => x.skill),
          ),
          this.reference.byCodes(
            tx,
            'occupations',
            s.occupations.map((x) => x.occupation),
          ),
        ]);
        const cleaned = cleanVacancySuggestions(
          s,
          new Set(skills.map((x) => x.code)),
          new Set(occupations.map((x) => x.code)),
        );
        stored = cleaned.clean;
        unknownSkills = cleaned.unknownSkills;
        unknownOccupations = cleaned.unknownOccupations;
      }
      await tx`UPDATE core.vacancy_extractions SET suggestions = ${tx.json(stored as never)},
          taxonomy_version = ${published?.code ?? null}
        WHERE vacancy_id = ${v.id}`;
      const top = stored.occupations[0];
      if (top && published) {
        await tx`INSERT INTO core.vacancy_classifications
            (vacancy_id, establishment_id, suggested_occupation_code, taxonomy_version)
          VALUES (${v.id}, ${v.establishment_id}, ${top.occupation}, ${published.code})
          ON CONFLICT (vacancy_id) DO UPDATE SET
            suggested_occupation_code = EXCLUDED.suggested_occupation_code, updated_at = now()`;
      }
      await this.audit.write(tx, {
        actor: { id: null, role: 'system' },
        action: 'vacancy.suggestions_stored',
        entity: { type: 'vacancy', id: v.id },
        establishmentId: v.establishment_id,
        modelVersion: `extractor=${s.extractor};lexicon=${s.lexicon};masking=${s.maskingVersion}`,
        payload: {
          jobId,
          vacancyVersion: s.vacancyVersion,
          extractor: s.extractor,
          lexicon: s.lexicon,
          taxonomyVersion: s.taxonomyVersion,
          taxonomyMismatch: mismatch,
          counts: vacancySuggestionCounts(stored),
          unknownSkills,
          unknownOccupations,
          suggestedOccupation: top?.occupation ?? null,
          maskedEntities: s.maskedEntities,
        },
      });
      return { stored: true };
    });
  }

  /** Step 4, on `ai_job.completed`. Safe to call any number of times. */
  async applyResult(jobId: string): Promise<void> {
    await this.system(async (tx) => {
      const [job] = await tx<
        { type: string; status: string; subject_id: string; error_code: string | null }[]
      >`SELECT type, status, subject_id, error_code FROM core.ai_jobs WHERE id = ${jobId}`;
      if (!job || job.type !== 'extract_vacancy') return;
      const [row] = await this.lockRow(tx, job.subject_id);
      if (!row || row.job_id !== jobId || row.status !== 'requested') return;
      let status: 'completed' | 'failed' = 'failed';
      let code = job.error_code ?? 'JOB_FAILED';
      if (job.status === 'succeeded') {
        if (row.suggestions) {
          status = 'completed';
          code = '';
        } else code = 'NO_SUGGESTIONS';
      } else if (job.status !== 'failed') return;
      await tx`UPDATE core.vacancy_extractions SET status = ${status},
          error_code = ${status === 'failed' ? code : null}, completed_at = now()
        WHERE vacancy_id = ${row.vacancy_id}`;
      await this.audit.write(tx, {
        actor: { id: null, role: 'system' },
        action:
          status === 'completed' ? 'vacancy.extraction_completed' : 'vacancy.extraction_failed',
        entity: { type: 'vacancy', id: row.vacancy_id },
        establishmentId: row.establishment_id,
        payload: { jobId, ...(status === 'failed' ? { errorCode: code } : {}) },
      });
    });
  }

  /** The employer's view, inside the caller's (tenant) transaction. */
  async view(tx: Tx, v: { id: string; title: string; description: string }) {
    const [row] = await tx<ExtractionRow[]>`SELECT * FROM core.vacancy_extractions
      WHERE vacancy_id = ${v.id}`;
    if (!row) return { status: 'none' as const };
    const outdated = sourceHash(v.title, v.description) !== row.source_hash;
    return {
      status: row.status,
      requestedAt: row.requested_at,
      completedAt: row.completed_at,
      errorCode: row.error_code,
      outdated,
      suggestions: row.status === 'completed' ? row.suggestions : null,
    };
  }

  /** Current, not outdated suggestions (for the provenance check of `extracted` skills). */
  async currentSuggestions(tx: Tx, v: { id: string; title: string; description: string }) {
    const [row] = await tx<ExtractionRow[]>`SELECT * FROM core.vacancy_extractions
      WHERE vacancy_id = ${v.id}`;
    if (!row || row.status !== 'completed' || !row.suggestions) return null;
    if (sourceHash(v.title, v.description) !== row.source_hash) return null;
    return row.suggestions;
  }
}
