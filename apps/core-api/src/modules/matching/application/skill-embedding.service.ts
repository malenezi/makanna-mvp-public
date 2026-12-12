import { createHash } from 'node:crypto';
import { HttpStatus, Inject } from '@nestjs/common';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { ReferenceService } from '../../reference-data';
import { EMBEDDING_DIMENSIONS, validateEmbedding, vectorLiteral } from '../domain/embedding';
import { AiJobsService } from './ai-jobs.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_CTX = { userId: null, role: 'system', establishmentId: null } as const;
const SYSTEM = { id: null, role: 'system' } as const;
/** Skills per page: about 0.7 MB of vectors per PUT, well under the internal body limit. */
export const SKILL_PAGE_SIZE = 64;

const refused = () =>
  new AppError(
    'EMBEDDING_NOT_ALLOWED',
    HttpStatus.CONFLICT,
    'These skills may not be embedded now',
  );

/** Stable job subject for a taxonomy version (ai_jobs.subject_id is a uuid; versions have codes). */
export function taxonomySubject(code: string): string {
  const h = createHash('sha256').update(`taxonomy_version:${code}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export interface SkillPage {
  taxonomyVersion: string;
  page: number;
  pages: number;
  inputHash: string;
  items: { code: string; ar: string; en: string }[];
}

/**
 * Vectors of the reference skills (T-05-07, A04, doc 05 M05/M06), for semantic skill similarity in the
 * matcher. Inputs are published labels only, never personal data. One `embed_skills` job per published
 * version, requested on `taxonomy.version_published` (and by the worker at start when the published
 * version has none); the AI service reads the skills page by page and returns one vector per skill.
 * A page is refused when the version is no longer the published one or its labels changed.
 */
export class SkillEmbeddingService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, SYSTEM_CTX, fn);
  }

  /** On `taxonomy.version_published`. Returns the job id, or null when there is nothing to embed. */
  async request(versionCode?: string): Promise<string | null> {
    return this.system(async (tx) => {
      const published = await this.reference.publishedSkills(tx);
      if (!published || published.skills.length === 0) return null;
      if (versionCode && versionCode !== published.version) return null;
      const subject = taxonomySubject(published.version);
      await this.jobs.cancelForSubject(tx, 'taxonomy_version', subject, 'SUPERSEDED', [
        'embed_skills',
      ]);
      const jobId = await this.jobs.create(tx, {
        type: 'embed_skills',
        subjectType: 'taxonomy_version',
        subjectId: subject,
      });
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'taxonomy.skill_embeddings_requested',
        entity: { type: 'taxonomy_version', id: published.version },
        payload: {
          jobId,
          skills: published.skills.length,
          pages: Math.ceil(published.skills.length / SKILL_PAGE_SIZE),
        },
      });
      return jobId;
    });
  }

  /**
   * At worker start: requests a job when the published version has no stored vectors and no job that
   * is open or succeeded. Returns the job id, or null when nothing was needed.
   */
  async ensureCurrent(): Promise<string | null> {
    const needed = await this.system(async (tx) => {
      const published = await this.reference.publishedSkills(tx);
      if (!published || published.skills.length === 0) return false;
      const [stored] = await tx`SELECT 1 FROM core.skill_embeddings
        WHERE taxonomy_version = ${published.version} LIMIT 1`;
      if (stored) return false;
      const [job] = await tx`SELECT 1 FROM core.ai_jobs WHERE type = 'embed_skills'
        AND subject_id = ${taxonomySubject(published.version)}
        AND status IN ('queued', 'dispatched', 'succeeded') LIMIT 1`;
      return !job;
    });
    return needed ? this.request() : null;
  }

  private async page(tx: Tx, jobId: string, page: number): Promise<SkillPage> {
    if (!UUID.test(jobId)) throw notFound();
    const [job] = await tx<{ type: string; status: string; subject_id: string }[]>`
      SELECT type, status, subject_id FROM core.ai_jobs WHERE id = ${jobId}`;
    if (!job || job.type !== 'embed_skills') throw notFound();
    if (job.status !== 'dispatched' && job.status !== 'queued') throw refused();
    const published = await this.reference.publishedSkills(tx);
    if (!published || taxonomySubject(published.version) !== job.subject_id) throw refused();
    const pages = Math.ceil(published.skills.length / SKILL_PAGE_SIZE);
    if (!Number.isInteger(page) || page < 0 || page >= pages) throw notFound();
    const items = published.skills
      .slice(page * SKILL_PAGE_SIZE, (page + 1) * SKILL_PAGE_SIZE)
      .map((s) => ({ code: s.code, ar: s.nameAr, en: s.nameEn ?? '' }));
    const inputHash = createHash('sha256')
      .update(JSON.stringify([published.version, items.map((i) => [i.code, i.ar, i.en])]))
      .digest('hex');
    return { taxonomyVersion: published.version, page, pages, inputHash, items };
  }

  async releaseInput(jobId: string, page: number): Promise<SkillPage> {
    return this.system((tx) => this.page(tx, jobId, page));
  }

  async store(jobId: string, page: number, body: unknown) {
    return this.system(async (tx) => {
      const p = await this.page(tx, jobId, page);
      if (typeof body !== 'object' || body === null || Array.isArray(body))
        throw validationFailed('body: object');
      const b = body as Record<string, unknown>;
      if (b.inputHash !== p.inputHash) throw refused();
      const items = b.items;
      if (!Array.isArray(items) || items.length !== p.items.length)
        throw validationFailed(`items: one per skill of page ${page}`);
      const codes = new Set(p.items.map((i) => i.code));
      const seen = new Set<string>();
      const problems: string[] = [];
      for (const [i, item] of items.entries()) {
        const it = item as { code?: unknown; vector?: unknown };
        if (typeof it?.code !== 'string' || !codes.has(it.code) || seen.has(it.code)) {
          problems.push(`items[${i}].code: a skill of this page, once`);
          continue;
        }
        seen.add(it.code);
        const v = validateEmbedding({ ...b, vector: it.vector }, p.inputHash);
        if (v.length) problems.push(...v.map((x) => `items[${i}].${x}`));
      }
      if (problems.length) throw validationFailed(problems.slice(0, 10).join('; '));
      const meta = b as {
        model: string;
        modelVersion: string;
        provider: string;
        inputFormat: string;
        maskingVersion: string;
      };
      const rows = (items as { code: string; vector: number[] }[]).map((it) => ({
        taxonomy_version: p.taxonomyVersion,
        skill_code: it.code,
        model: meta.model,
        model_version: meta.modelVersion,
        provider: meta.provider,
        input_format: meta.inputFormat,
        input_hash: p.inputHash,
        embedding: vectorLiteral(it.vector),
        job_id: jobId,
      }));
      await tx`INSERT INTO core.skill_embeddings ${tx(rows)}
        ON CONFLICT (taxonomy_version, skill_code, model, model_version) DO UPDATE SET
          provider = EXCLUDED.provider, input_format = EXCLUDED.input_format,
          input_hash = EXCLUDED.input_hash, embedding = EXCLUDED.embedding,
          job_id = EXCLUDED.job_id, created_at = now()`;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'taxonomy.skill_embeddings_stored',
        entity: { type: 'taxonomy_version', id: p.taxonomyVersion },
        modelVersion: `${meta.provider}:${meta.model}@${meta.modelVersion};input=${meta.inputFormat}`,
        payload: {
          jobId,
          page,
          pages: p.pages,
          skills: rows.length,
          dimensions: EMBEDDING_DIMENSIONS,
        },
      });
      return { stored: rows.length };
    });
  }

  /**
   * Similarity between each wanted skill and every other skill of the published version, for the
   * given model, at or above `min` (inside the caller's transaction). Empty when the skills have no
   * vectors yet: the matcher then gives no related-skill credit.
   */
  async similarities(
    tx: Tx,
    wanted: string[],
    model: string,
    modelVersion: string,
    min: number,
  ): Promise<Record<string, Record<string, number>>> {
    if (wanted.length === 0) return {};
    const rows = await tx<{ a: string; b: string; sim: number }[]>`
      SELECT a.skill_code AS a, b.skill_code AS b, (1 - (a.embedding <=> b.embedding))::float8 AS sim
      FROM core.skill_embeddings a
      JOIN core.skill_embeddings b ON b.taxonomy_version = a.taxonomy_version
        AND b.model = a.model AND b.model_version = a.model_version AND b.skill_code <> a.skill_code
      JOIN ref.taxonomy_versions v ON v.code = a.taxonomy_version AND v.status = 'published'
      WHERE a.skill_code = ANY(${wanted}) AND a.model = ${model} AND a.model_version = ${modelVersion}
        AND 1 - (a.embedding <=> b.embedding) >= ${min}
      ORDER BY a.skill_code, b.skill_code`;
    const out: Record<string, Record<string, number>> = {};
    for (const r of rows) (out[r.a] ??= {})[r.b] = Math.round(r.sim * 1e4) / 1e4;
    return out;
  }

  /** On `ai_job.completed` for a failed job: recorded, nothing stored. */
  async applyResult(jobId: string): Promise<void> {
    await this.system(async (tx) => {
      const [job] = await tx<{ type: string; status: string; error_code: string | null }[]>`
        SELECT type, status, error_code FROM core.ai_jobs WHERE id = ${jobId}`;
      if (!job || job.type !== 'embed_skills' || job.status !== 'failed') return;
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'taxonomy.skill_embeddings_failed',
        entity: { type: 'ai_job', id: jobId },
        payload: { jobId, errorCode: job.error_code ?? 'JOB_FAILED' },
      });
    });
  }
}
