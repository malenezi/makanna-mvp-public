import { Inject } from '@nestjs/common';
import type { RequestContext } from '../../../common/auth/request-context';
import { notFound } from '../../../common/errors';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { VacancyService } from '../../vacancies';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_CTX = { userId: null, role: 'system', establishmentId: null } as const;

export type MatchingStatus = 'not_run' | 'running' | 'awaiting_review' | 'failed';

/**
 * Read views of match runs (part of T-06-01, C4.1, C4.2; decision D-25 of 12 Dec 2026).
 *
 * - Platform administrators read scored runs and their ranked lists until review assignments exist
 *   (T-06-04). Candidates appear only under the run's pseudonymous reference: no name, contact, user id
 *   or CV text. Every ranked-list read is audited (`match_run.viewed`, BR-08).
 * - The employer sees only whether matching ran and that the list waits for review: no count, score
 *   or candidate data (BR-01).
 * Nothing here changes a result, rejects anyone or reaches an employer (BR-02).
 */
export class RankedListService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(VacancyService) private readonly vacancies: VacancyService,
  ) {}

  private admin<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(
      this.sql,
      { userId: ctx.userId, role: 'platform_admin', establishmentId: null },
      fn,
    );
  }

  async listScored(ctx: RequestContext) {
    return this.admin(ctx, async (tx) => {
      const rows = await tx<
        {
          id: string;
          vacancy_id: string;
          completed_at: Date;
          scored: number | null;
          scoring_config_version: string;
          provisional: boolean;
        }[]
      >`SELECT DISTINCT ON (m.vacancy_id) m.id, m.vacancy_id, m.completed_at, m.scored,
          m.scoring_config_version, c.provisional
        FROM core.match_runs m JOIN core.scoring_configs c ON c.version = m.scoring_config_version
        WHERE m.status = 'scored'
        ORDER BY m.vacancy_id, m.completed_at DESC`;
      const recent = rows
        .sort((a, b) => b.completed_at.getTime() - a.completed_at.getTime())
        .slice(0, 50);
      const titles = await this.vacancies.titles(
        tx,
        recent.map((r) => r.vacancy_id),
      );
      return {
        runs: recent.map((r) => ({
          id: r.id,
          vacancyId: r.vacancy_id,
          vacancyTitle: titles.get(r.vacancy_id) ?? '',
          completedAt: r.completed_at.toISOString(),
          scored: r.scored ?? 0,
          scoringConfigVersion: r.scoring_config_version,
          provisionalConfig: r.provisional,
        })),
      };
    });
  }

  async rankedList(ctx: RequestContext, runId: string) {
    if (!UUID.test(runId)) throw notFound();
    return this.admin(ctx, async (tx) => {
      const [run] = await tx<
        {
          id: string;
          vacancy_id: string;
          establishment_id: string;
          completed_at: Date;
          pool_size: number | null;
          recalled: number | null;
          scored: number | null;
          filter_log: Record<string, unknown> | null;
          scoring_config_version: string;
          scorer_version: string | null;
          explanation_version: string | null;
          embedding_model: string | null;
          embedding_model_version: string | null;
          provisional: boolean;
        }[]
      >`SELECT m.id, m.vacancy_id, m.establishment_id, m.completed_at, m.pool_size, m.recalled,
          m.scored, m.filter_log, m.scoring_config_version, m.scorer_version, m.explanation_version,
          m.embedding_model, m.embedding_model_version, c.provisional
        FROM core.match_runs m JOIN core.scoring_configs c ON c.version = m.scoring_config_version
        WHERE m.id = ${runId} AND m.status = 'scored'`;
      if (!run) throw notFound();
      const rows = await tx<
        {
          user_id: string;
          candidate_ref: string;
          rank_system: number;
          composite: string;
          components: Record<string, number | null>;
          reasons: { code: string; text: { ar: string; en: string } }[];
          below_threshold: boolean;
          filters: Record<string, unknown>;
        }[]
      >`SELECT user_id, candidate_ref, rank_system, composite, components, reasons, below_threshold, filters
        FROM core.match_results WHERE run_id = ${run.id} AND status = 'scored'
        ORDER BY rank_system`;
      // BR-05: a seeker who has withdrawn matching consent since the run is never shown again.
      const standing = new Set(
        (
          await withContext(
            this.sql,
            SYSTEM_CTX,
            (sys) => sys<{ user_id: string }[]>`SELECT user_id FROM core.matching_pool
              WHERE user_id = ANY(${rows.map((r) => r.user_id)})`,
          )
        ).map((r) => r.user_id),
      );
      const results = rows.filter((r) => standing.has(r.user_id));
      const [{ n: before } = { n: 0 }] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM core.match_results
        WHERE run_id = ${run.id} AND status = 'consent_withdrawn'`;
      const notShown = before + rows.length - results.length;
      const titles = await this.vacancies.titles(tx, [run.vacancy_id]);
      await this.audit.write(tx, {
        actor: { id: ctx.userId, role: 'platform_admin' },
        action: 'match_run.viewed',
        entity: { type: 'vacancy', id: run.vacancy_id },
        establishmentId: run.establishment_id,
        requestId: ctx.requestId,
        payload: { runId: run.id, results: results.length },
      });
      return {
        run: {
          id: run.id,
          vacancyId: run.vacancy_id,
          vacancyTitle: titles.get(run.vacancy_id) ?? '',
          completedAt: run.completed_at.toISOString(),
          poolSize: run.pool_size,
          recalled: run.recalled,
          scored: run.scored,
          provisionalConfig: run.provisional,
          filterLog: run.filter_log,
          versions: {
            scoringConfig: run.scoring_config_version,
            scorer: run.scorer_version,
            explanations: run.explanation_version,
            embeddingModel: run.embedding_model
              ? `${run.embedding_model}@${(run.embedding_model_version ?? '').slice(0, 12)}`
              : null,
          },
        },
        results: results.map((r) => ({
          candidateRef: r.candidate_ref,
          rank: r.rank_system,
          composite: Number(r.composite),
          components: r.components,
          reasons: (r.reasons ?? []).map((x) => ({ code: x.code, text: x.text })),
          belowThreshold: r.below_threshold,
          filters: r.filters,
        })),
        notShown,
      };
    });
  }

  /** Employer view: the vacancy must be readable by the caller (404 otherwise); then status only. */
  async status(ctx: RequestContext, vacancyId: string) {
    await this.vacancies.get(ctx, vacancyId);
    const [last] = await withContext(
      this.sql,
      SYSTEM_CTX,
      (tx) => tx<{ status: string; created_at: Date; completed_at: Date | null }[]>`
        SELECT status, created_at, completed_at FROM core.match_runs
        WHERE vacancy_id = ${vacancyId} AND status <> 'superseded'
        ORDER BY created_at DESC LIMIT 1`,
    );
    const status: MatchingStatus = !last
      ? 'not_run'
      : last.status === 'scored'
        ? 'awaiting_review'
        : last.status === 'failed'
          ? 'failed'
          : 'running';
    return {
      status,
      updatedAt: last ? (last.completed_at ?? last.created_at).toISOString() : null,
    };
  }
}
