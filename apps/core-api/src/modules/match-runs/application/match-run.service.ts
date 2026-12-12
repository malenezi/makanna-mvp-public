import { HttpStatus, Inject } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { loadConfig } from '../../../config';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { CandidatePoolService } from '../../candidates';
import { AiJobsService, SkillEmbeddingService } from '../../matching';
import { ReferenceService } from '../../reference-data';
import { VacancyEmbeddingService } from '../../vacancies';
import {
  FILTERS,
  type FilterMode,
  MATCH_INPUT_FORMAT,
  type ScoredResult,
  candidateRef,
  releaseHash,
  validateReasons,
  validateResults,
} from '../domain/match-run';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_CTX = { userId: null, role: 'system', establishmentId: null } as const;
const SYSTEM = { id: null, role: 'system' } as const;

const refused = () =>
  new AppError('MATCHING_NOT_ALLOWED', HttpStatus.CONFLICT, 'This match run may not proceed now');

interface ConfigRow {
  version: string;
  weights: Record<string, number>;
  related_skill_threshold: string;
  related_skill_credit: string;
  below_threshold: string;
  recall_size: number;
  filters: Record<string, FilterMode>;
}

interface RunRow {
  id: string;
  vacancy_id: string;
  establishment_id: string;
  vacancy_version: number;
  status: string;
  scoring_config_version: string;
  required_skills: string[] | null;
  preferred_skills: string[] | null;
}

/**
 * M06 match runs (T-05-08, C4.1, BR-02, BR-03, BR-05, BR-07).
 *
 * - `request` when a vacancy's vector is stored: one `match_vacancy` job and run, earlier open runs
 *   superseded; the active scoring configuration is fixed on the run.
 * - `releaseInput` (signed GET): evaluates and logs the eligibility checks over the matching pool,
 *   recalls the nearest profiles with HNSW, records each recalled seeker under a pseudonymous ref and
 *   releases allow-listed features only. Refused if the vacancy changed or lost its current vector.
 * - `store` (signed PUT): validates one result per released ref, re-checks matching consent (a seeker
 *   who withdrew meanwhile is marked, never scored) and stores ranks, components and evidence.
 *
 * Results wait for a reviewer: nothing here moves an application or rejects anyone (BR-01, BR-02).
 */
export class MatchRunService {
  private readonly levels = loadConfig().vacancies;

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(SkillEmbeddingService) private readonly skills: SkillEmbeddingService,
    @Inject(VacancyEmbeddingService) private readonly vacancies: VacancyEmbeddingService,
    @Inject(CandidatePoolService) private readonly pool: CandidatePoolService,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, SYSTEM_CTX, fn);
  }

  private async config(tx: Tx, version?: string): Promise<ConfigRow> {
    const [c] = version
      ? await tx<ConfigRow[]>`SELECT * FROM core.scoring_configs WHERE version = ${version}`
      : await tx<ConfigRow[]>`SELECT * FROM core.scoring_configs WHERE status = 'active'`;
    if (!c) throw refused();
    return c;
  }

  /** On `vacancy.embedding_stored`. Returns the run id, or null when the vacancy cannot be matched. */
  async request(vacancyId: string): Promise<string | null> {
    if (!UUID.test(vacancyId)) return null;
    return this.system(async (tx) => {
      const source = await this.vacancies.matchSource(tx, vacancyId);
      if (!source) return null;
      const cfg = await this.config(tx);
      await tx`UPDATE core.match_runs SET status = 'superseded', completed_at = now()
        WHERE vacancy_id = ${vacancyId} AND status IN ('requested', 'released')`;
      await this.jobs.cancelForSubject(tx, 'vacancy', vacancyId, 'SUPERSEDED', ['match_vacancy']);
      const jobId = await this.jobs.create(tx, {
        type: 'match_vacancy',
        subjectType: 'vacancy',
        subjectId: vacancyId,
        establishmentId: source.establishmentId,
      });
      const [run] = await tx<{ id: string }[]>`INSERT INTO core.match_runs
          (vacancy_id, establishment_id, vacancy_version, job_id, scoring_config_version)
        VALUES (${vacancyId}, ${source.establishmentId}, ${source.version}, ${jobId}, ${cfg.version})
        RETURNING id`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'match_run.requested',
        entity: { type: 'vacancy', id: vacancyId },
        establishmentId: source.establishmentId,
        modelVersion: `config=${cfg.version}`,
        payload: { runId: run!.id, jobId, scoringConfig: cfg.version },
      });
      return run!.id;
    });
  }

  private async runOfJob(tx: Tx, jobId: string): Promise<RunRow> {
    if (!UUID.test(jobId)) throw notFound();
    const [job] = await tx<{ type: string; status: string }[]>`
      SELECT type, status FROM core.ai_jobs WHERE id = ${jobId}`;
    if (!job || job.type !== 'match_vacancy') throw notFound();
    if (job.status !== 'dispatched' && job.status !== 'queued') throw refused();
    const [run] = await tx<
      RunRow[]
    >`SELECT id, vacancy_id, establishment_id, vacancy_version, status,
      scoring_config_version, required_skills, preferred_skills
      FROM core.match_runs WHERE job_id = ${jobId} FOR UPDATE`;
    if (!run) throw notFound();
    if (run.status !== 'requested' && run.status !== 'released') throw refused();
    return run;
  }

  /**
   * Arabic and English names of the skills and languages a reason may cite (reference data only,
   * nothing about a person). Language names come from the runtime's CLDR data.
   */
  private async labels(tx: Tx, skillCodes: string[], languageCodes: string[]) {
    const wanted = new Set(skillCodes);
    const published = await this.reference.publishedSkills(tx);
    const skills: Record<string, { ar: string; en?: string }> = {};
    for (const s of published?.skills ?? [])
      if (wanted.has(s.code))
        skills[s.code] = s.nameEn ? { ar: s.nameAr, en: s.nameEn } : { ar: s.nameAr };
    const ar = new Intl.DisplayNames(['ar'], { type: 'language', fallback: 'none' });
    const en = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
    const languages: Record<string, { ar: string; en: string }> = {};
    for (const code of new Set(languageCodes)) {
      const a = ar.of(code);
      const e = en.of(code);
      if (a && e) languages[code] = { ar: a, en: e };
    }
    return { skills, languages };
  }

  async releaseInput(jobId: string) {
    return this.system(async (tx) => {
      const run = await this.runOfJob(tx, jobId);
      const source = await this.vacancies.matchSource(tx, run.vacancy_id);
      if (!source || source.version !== run.vacancy_version) throw refused();
      const cfg = await this.config(tx, run.scoring_config_version);
      const mode = (f: string): FilterMode => (cfg.filters[f] === 'exclude' ? 'exclude' : 'flag');
      const { qualificationLevels, languageLevels } = this.levels;
      const recall = await this.pool.recall(tx, {
        vector: source.embedding.vector,
        model: source.embedding.model,
        modelVersion: source.embedding.modelVersion,
        limit: cfg.recall_size,
        city: source.city,
        experienceMin: source.experienceMin,
        qualificationLevel: source.qualificationLevel,
        qualificationLevels,
        languageLevels,
        exclude: {
          location: mode('location') === 'exclude',
          experience: mode('experience') === 'exclude',
          qualification: mode('qualification') === 'exclude',
        },
      });
      const related = Number(cfg.related_skill_threshold);
      const skillSimilarity = await this.skills.similarities(
        tx,
        [...source.required, ...source.preferred],
        source.embedding.model,
        source.embedding.modelVersion,
        related,
      );
      const labels = await this.labels(
        tx,
        [
          ...source.required,
          ...source.preferred,
          ...Object.values(skillSimilarity).flatMap((m) => Object.keys(m)),
        ],
        (Array.isArray(source.languages) ? source.languages : []).map((l) => l.code),
      );
      const candidates = recall.candidates.map((c) => ({
        ref: candidateRef(run.vacancy_id, c.userId),
        skills: c.skills,
        similarity: c.similarity,
        experienceYears: c.experienceYears,
        qualificationRank: c.qualificationRank,
        languages: c.languages,
        filters: c.filters,
      }));
      const qRank = source.qualificationLevel
        ? qualificationLevels.indexOf(source.qualificationLevel)
        : -1;
      const input = {
        inputFormat: MATCH_INPUT_FORMAT,
        vacancyId: run.vacancy_id,
        config: {
          version: cfg.version,
          weights: cfg.weights,
          relatedSkillThreshold: related,
          relatedSkillCredit: Number(cfg.related_skill_credit),
          belowThreshold: Number(cfg.below_threshold),
        },
        vacancy: {
          required: source.required,
          preferred: source.preferred,
          experienceMin: source.experienceMin,
          experienceMax: source.experienceMax,
          qualificationRank: qRank >= 0 ? qRank : null,
          languages: (Array.isArray(source.languages) ? source.languages : [])
            .map((l) => ({ code: l.code, rank: languageLevels.indexOf(l.level) }))
            .filter((l) => l.rank >= 0)
            .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)),
        },
        skillSimilarity,
        labels,
        embedding: { model: source.embedding.model, modelVersion: source.embedding.modelVersion },
        candidates,
      };
      const filterLog = {
        ...Object.fromEntries(FILTERS.map((f) => [f, { mode: mode(f), failed: recall.failed[f] }])),
        excluded: recall.excluded,
        stale: recall.stale,
      };
      await tx`DELETE FROM core.match_results WHERE run_id = ${run.id}`;
      if (recall.candidates.length)
        await tx`INSERT INTO core.match_results ${tx(
          recall.candidates.map((c, i) => ({
            run_id: run.id,
            establishment_id: run.establishment_id,
            user_id: c.userId,
            candidate_ref: candidates[i]!.ref,
            similarity: c.similarity,
            filters: c.filters as unknown as string,
            released_skills: c.skills,
          })),
        )}`;
      const hash = releaseHash(JSON.stringify(input));
      await tx`UPDATE core.match_runs SET status = 'released', released_at = now(),
          embedding_model = ${source.embedding.model},
          embedding_model_version = ${source.embedding.modelVersion},
          release_hash = ${hash}, pool_size = ${recall.poolSize},
          required_skills = ${source.required}, preferred_skills = ${source.preferred},
          filter_log = ${tx.json(filterLog)}, recalled = ${candidates.length}
        WHERE id = ${run.id}`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'match_run.released',
        entity: { type: 'vacancy', id: run.vacancy_id },
        establishmentId: run.establishment_id,
        modelVersion: `config=${cfg.version};embedding=${source.embedding.model}@${source.embedding.modelVersion}`,
        payload: {
          runId: run.id,
          pool: recall.poolSize,
          recalled: candidates.length,
          filters: filterLog,
          releaseHash: hash,
        },
      });
      return input;
    });
  }

  async store(jobId: string, body: unknown) {
    return this.system(async (tx) => {
      const run = await this.runOfJob(tx, jobId);
      if (run.status !== 'released') throw refused();
      const rows = await tx<
        { user_id: string; candidate_ref: string; released_skills: string[] | null }[]
      >`SELECT user_id, candidate_ref, released_skills FROM core.match_results
        WHERE run_id = ${run.id}`;
      const problems = validateResults(
        body,
        new Set(rows.map((r) => r.candidate_ref)),
        run.scoring_config_version,
      );
      const b = body as {
        scorer: string;
        inputHash: string;
        explanations?: unknown;
        results: ScoredResult[];
      };
      if (!problems.length) {
        // AI-05 in core as well: every reason must cite only the evidence released for that seeker.
        if (typeof b.explanations !== 'string' || !/^reasons-v[0-9]{1,4}$/.test(b.explanations))
          problems.push('explanations');
        const held = new Map(rows.map((r) => [r.candidate_ref, new Set(r.released_skills ?? [])]));
        const required = new Set(run.required_skills ?? []);
        const preferred = new Set(run.preferred_skills ?? []);
        for (const [i, r] of b.results.entries())
          problems.push(
            ...validateReasons(r.reasons, { held: held.get(r.ref)!, required, preferred }).map(
              (x) => `results[${i}].${x}`,
            ),
          );
      }
      if (problems.length) throw validationFailed(problems.slice(0, 20).join('; '));
      // BR-05 at the last step: a seeker who withdrew matching consent since the release is marked.
      const standing = new Set(
        (
          await tx<{ user_id: string }[]>`SELECT user_id FROM core.matching_pool
            WHERE user_id = ANY(${rows.map((r) => r.user_id)})`
        ).map((r) => r.user_id),
      );
      const withdrawn = rows.filter((r) => !standing.has(r.user_id)).map((r) => r.candidate_ref);
      const scored = b.results.map((r) => ({
        ref: r.ref,
        rank: r.rank,
        composite: r.composite,
        components: r.components,
        evidence: r.evidence,
        reasons: r.reasons,
        below: r.belowThreshold,
      }));
      if (scored.length)
        await tx`UPDATE core.match_results m SET status = 'scored', rank_system = x.rank,
            composite = x.composite, components = x.components, evidence = x.evidence,
            reasons = x.reasons, below_threshold = x.below
          FROM jsonb_to_recordset(${tx.json(scored as never)}) AS x(ref text, rank int, composite numeric,
            components jsonb, evidence jsonb, reasons jsonb, below boolean)
          WHERE m.run_id = ${run.id} AND m.candidate_ref = x.ref`;
      if (withdrawn.length)
        await tx`UPDATE core.match_results SET status = 'consent_withdrawn', rank_system = NULL,
            composite = NULL, components = NULL, evidence = NULL, reasons = NULL,
            below_threshold = NULL
          WHERE run_id = ${run.id} AND candidate_ref = ANY(${withdrawn})`;
      const counted = scored.length - withdrawn.length;
      await tx`UPDATE core.match_runs SET status = 'scored', completed_at = now(),
          scorer_version = ${b.scorer}, scored_input_hash = ${b.inputHash}, scored = ${counted},
          explanation_version = ${b.explanations as string}
        WHERE id = ${run.id}`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'match_run.scored',
        entity: { type: 'vacancy', id: run.vacancy_id },
        establishmentId: run.establishment_id,
        modelVersion: `scorer=${b.scorer};config=${run.scoring_config_version};explanations=${b.explanations as string}`,
        payload: {
          runId: run.id,
          scored: counted,
          consentWithdrawn: withdrawn.length,
          belowThreshold: scored.filter((s) => s.below).length,
          inputHash: b.inputHash,
        },
      });
      return { stored: counted, consentWithdrawn: withdrawn.length };
    });
  }

  /** On `ai_job.completed` for a failed job: the run is marked failed with the job's code. */
  async applyResult(jobId: string): Promise<void> {
    await this.system(async (tx) => {
      const [job] = await tx<{ type: string; status: string; error_code: string | null }[]>`
        SELECT type, status, error_code FROM core.ai_jobs WHERE id = ${jobId}`;
      if (!job || job.type !== 'match_vacancy' || job.status !== 'failed') return;
      const [run] = await tx<{ id: string; vacancy_id: string; establishment_id: string }[]>`
        UPDATE core.match_runs SET status = 'failed', completed_at = now(),
          error_code = ${job.error_code ?? 'JOB_FAILED'}
        WHERE job_id = ${jobId} AND status IN ('requested', 'released')
        RETURNING id, vacancy_id, establishment_id`;
      if (!run) return;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'match_run.failed',
        entity: { type: 'vacancy', id: run.vacancy_id },
        establishmentId: run.establishment_id,
        payload: { runId: run.id, jobId, errorCode: job.error_code ?? 'JOB_FAILED' },
      });
    });
  }
}
