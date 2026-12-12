import { Inject } from '@nestjs/common';
import type { Tx } from '../../../db/database';
import { embeddingInputHash, type EmbeddingSegment } from '../../matching';
import { ReferenceService } from '../../reference-data';

export interface PoolQuery {
  /** pgvector text of the vacancy vector, and the model it came from: only vectors of that model. */
  vector: string;
  model: string;
  modelVersion: string;
  limit: number;
  city: string | null;
  experienceMin: number | null;
  qualificationLevel: string | null;
  /** Ordered configuration lists: an index is a rank. */
  qualificationLevels: string[];
  languageLevels: string[];
  /** Filters that exclude before recall; the others are only evaluated and reported (BR-07). */
  exclude: { location: boolean; experience: boolean; qualification: boolean };
}

export interface PoolCandidate {
  userId: string;
  similarity: number;
  skills: string[];
  experienceYears: number;
  qualificationRank: number | null;
  languages: { code: string; rank: number }[];
  filters: {
    location: boolean | null;
    experience: boolean | null;
    qualification: boolean | null;
  };
}

export interface PoolRecall {
  poolSize: number;
  failed: { location: number; experience: number; qualification: number };
  excluded: number;
  stale: number;
  candidates: PoolCandidate[];
}

/**
 * M03 side of a match run (T-05-08, C4.1, BR-05, BR-07), inside the caller's `system` transaction.
 *
 * The pool is `core.matching_pool`: seekers whose matching consent stands now and whose skills are
 * confirmed. Every eligibility check is evaluated for the whole pool and counted; a check set to
 * exclude removes failing seekers before recall, the others travel as flags. Recall uses the HNSW
 * index on the profile vectors of the vacancy's model. A vector made from an older skill list is
 * dropped and counted (`stale`), never scored.
 *
 * Features are allow-listed: skills, experience years, qualification rank, language ranks. No name,
 * contact, age, gender, nationality or free text leaves this module.
 */
export class CandidatePoolService {
  constructor(@Inject(ReferenceService) private readonly reference: ReferenceService) {}

  async recall(tx: Tx, q: PoolQuery): Promise<PoolRecall> {
    const ef = String(Math.min(1000, Math.max(100, q.limit * 2)));
    await tx`SELECT set_config('hnsw.ef_search', ${ef}, true),
      set_config('hnsw.iterative_scan', 'relaxed_order', true)`;
    const checked = tx`
      SELECT mp.user_id,
        (${q.city}::text IS NULL OR p.city = ${q.city} OR ${q.city} = ANY(p.preferred_cities)) AS f_location,
        (${q.experienceMin}::int IS NULL OR coalesce(x.years, 0) >= ${q.experienceMin}) AS f_experience,
        (${q.qualificationLevel}::text IS NULL OR coalesce(qr.rank, -1)
          >= array_position(${q.qualificationLevels}::text[], ${q.qualificationLevel}) - 1) AS f_qualification
      FROM core.matching_pool mp
      JOIN core.candidate_profiles p ON p.user_id = mp.user_id
      LEFT JOIN LATERAL (
        SELECT sum(upper(r) - lower(r)) / 365.25 AS years
        FROM unnest((SELECT range_agg(daterange(e.start_month, coalesce(e.end_month, current_date), '[]'))
          FROM core.candidate_experiences e WHERE e.user_id = mp.user_id)) r
      ) x ON true
      LEFT JOIN LATERAL (
        SELECT max(array_position(${q.qualificationLevels}::text[], c.level)) - 1 AS rank
        FROM core.candidate_qualifications c WHERE c.user_id = mp.user_id
      ) qr ON true`;
    const [counts] = await tx<
      { pool: number; loc: number; exp: number; qual: number; excluded: number }[]
    >`SELECT count(*)::int AS pool,
        count(*) FILTER (WHERE NOT f_location)::int AS loc,
        count(*) FILTER (WHERE NOT f_experience)::int AS exp,
        count(*) FILTER (WHERE NOT f_qualification)::int AS qual,
        count(*) FILTER (WHERE (${q.exclude.location} AND NOT f_location)
          OR (${q.exclude.experience} AND NOT f_experience)
          OR (${q.exclude.qualification} AND NOT f_qualification))::int AS excluded
      FROM (${checked}) c`;
    const recalled = await tx<
      {
        user_id: string;
        similarity: number;
        input_hash: string;
        f_location: boolean;
        f_experience: boolean;
        f_qualification: boolean;
      }[]
    >`WITH eligible AS (
        SELECT * FROM (${checked}) c
        WHERE NOT ((${q.exclude.location} AND NOT f_location)
          OR (${q.exclude.experience} AND NOT f_experience)
          OR (${q.exclude.qualification} AND NOT f_qualification))
      ), nearest AS (
        SELECT ce.user_id, ce.input_hash, ce.embedding <=> ${q.vector}::vector AS distance
        FROM core.candidate_embeddings ce
        WHERE ce.model = ${q.model} AND ce.model_version = ${q.modelVersion}
          AND ce.user_id IN (SELECT user_id FROM eligible)
        ORDER BY ce.embedding <=> ${q.vector}::vector
        LIMIT ${q.limit}
      )
      SELECT n.user_id, (1 - n.distance)::float8 AS similarity, n.input_hash,
        e.f_location, e.f_experience, e.f_qualification
      FROM nearest n JOIN eligible e ON e.user_id = n.user_id
      ORDER BY n.distance, n.user_id`;
    const ids = recalled.map((r) => r.user_id);
    const [skills, features] = await Promise.all([
      tx<{ user_id: string; skill_code: string }[]>`
        SELECT user_id, skill_code FROM core.candidate_skills WHERE user_id = ANY(${ids})
        ORDER BY user_id, skill_code`,
      tx<{ user_id: string; years: number | null; rank: number | null; languages: unknown }[]>`
        SELECT p.user_id, x.years::float8 AS years, qr.rank, p.languages
        FROM core.candidate_profiles p
        LEFT JOIN LATERAL (
          SELECT sum(upper(r) - lower(r)) / 365.25 AS years
          FROM unnest((SELECT range_agg(daterange(e.start_month, coalesce(e.end_month, current_date), '[]'))
            FROM core.candidate_experiences e WHERE e.user_id = p.user_id)) r
        ) x ON true
        LEFT JOIN LATERAL (
          SELECT max(array_position(${q.qualificationLevels}::text[], c.level)) - 1 AS rank
          FROM core.candidate_qualifications c WHERE c.user_id = p.user_id
        ) qr ON true
        WHERE p.user_id = ANY(${ids})`,
    ]);
    const byUser = new Map<string, string[]>();
    for (const s of skills) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s.skill_code]);
    const labels = new Map(
      (
        await this.reference.byCodes(tx, 'skills', [...new Set(skills.map((s) => s.skill_code))])
      ).map((l) => [l.code, l]),
    );
    const feat = new Map(features.map((f) => [f.user_id, f]));
    const out: PoolCandidate[] = [];
    let stale = 0;
    for (const r of recalled) {
      const codes = byUser.get(r.user_id) ?? [];
      const segments: EmbeddingSegment[] = codes
        .map((c) => labels.get(c))
        .filter((l) => l !== undefined)
        .map((l) => ({ kind: 'skill', ar: l.nameAr, en: l.nameEn ?? '' }));
      if (segments.length === 0 || embeddingInputHash(segments) !== r.input_hash) {
        stale += 1;
        continue;
      }
      const f = feat.get(r.user_id);
      const langs = Array.isArray(f?.languages)
        ? (f.languages as { code?: unknown; level?: unknown }[])
        : [];
      out.push({
        userId: r.user_id,
        similarity: Math.round(r.similarity * 1e6) / 1e6,
        skills: codes,
        experienceYears: Math.round((f?.years ?? 0) * 10) / 10,
        qualificationRank: f?.rank ?? null,
        languages: langs
          .filter((l) => typeof l?.code === 'string' && typeof l?.level === 'string')
          .map((l) => ({
            code: l.code as string,
            rank: q.languageLevels.indexOf(l.level as string),
          }))
          .filter((l) => l.rank >= 0)
          .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)),
        // null when the vacancy does not ask for it (no city, minimum or level): nothing to flag.
        filters: {
          location: q.city ? r.f_location : null,
          experience: q.experienceMin ? r.f_experience : null,
          qualification: q.qualificationLevel ? r.f_qualification : null,
        },
      });
    }
    return {
      poolSize: counts!.pool,
      failed: { location: counts!.loc, experience: counts!.exp, qualification: counts!.qual },
      excluded: counts!.excluded,
      stale,
      candidates: out,
    };
  }
}
