import type { Queryable } from '../../../db/database';

export interface ReferenceItem {
  code: string;
  nameAr: string;
  nameEn: string | null;
  familyCode?: string | null;
}

export interface TaxonomyVersionView {
  code: string;
  label: string;
  sample: boolean;
  publishedAt: Date;
}

/** C3.7: guidance only. It never filters candidates and never enters a score (BR-07). */
export interface LocalizationGuidance {
  ratioPercent: number | null;
  establishmentThreshold: number | null;
  effectiveDate: string;
  source: string;
  sourceUpdated: string;
  guidanceOnly: true;
}

export interface OccupationDetail extends ReferenceItem {
  familyNameAr: string;
  familyNameEn: string | null;
  localization: LocalizationGuidance | null;
}

export type ReferenceKind = 'job_families' | 'occupations' | 'skills' | 'economic_activities';

export interface SearchQuery {
  q?: string;
  family?: string;
  limit: number;
}

const HAS_FAMILY: Record<ReferenceKind, boolean> = {
  job_families: false,
  occupations: true,
  skills: true,
  economic_activities: false,
};

/**
 * Reads the published taxonomy version only, so every screen and every match uses the same codes.
 * Search folds Arabic spellings in the database (ref.normalize_ar, same rules as the web Combobox):
 * prefix matches first, then matches inside the name.
 */
export class ReferenceService {
  async currentVersion(db: Queryable): Promise<TaxonomyVersionView | null> {
    const [v] = await db<
      { code: string; label: string; sample: boolean; published_at: Date }[]
    >`SELECT code, label, sample, published_at FROM ref.taxonomy_versions WHERE status = 'published'`;
    return v
      ? { code: v.code, label: v.label, sample: v.sample, publishedAt: v.published_at }
      : null;
  }

  async search(db: Queryable, kind: ReferenceKind, query: SearchQuery): Promise<ReferenceItem[]> {
    const table = db(`ref.${kind}`);
    const q = query.q?.trim() ?? '';
    const searching = q !== '';
    const familyCol = HAS_FAMILY[kind] ? db`t.family_code` : db`NULL::text`;
    const rows = await db<
      { code: string; name_ar: string; name_en: string | null; family_code: string | null }[]
    >`
      WITH v AS (SELECT id FROM ref.taxonomy_versions WHERE status = 'published'),
           -- What people type is literal text: LIKE wildcards in it are escaped.
           n AS (SELECT replace(replace(replace(ref.normalize_ar(${q}), '\\', '\\\\'), '%', '\\%'), '_', '\\_') AS q)
      SELECT t.code, t.name_ar, t.name_en, ${familyCol} AS family_code
      FROM ${table} t, v, n
      WHERE t.version_id = v.id
        ${searching ? db`AND t.search_text LIKE '%' || n.q || '%'` : db``}
        ${query.family && HAS_FAMILY[kind] ? db`AND t.family_code = ${query.family}` : db``}
      ORDER BY ${searching ? db`(t.search_text LIKE n.q || '%') DESC,` : db``}
        t.name_ar, t.code
      LIMIT ${query.limit}`;
    return rows.map((r) => {
      const item: ReferenceItem = { code: r.code, nameAr: r.name_ar, nameEn: r.name_en };
      if (HAS_FAMILY[kind]) item.familyCode = r.family_code;
      return item;
    });
  }

  /** True when the code exists in the published version (used to validate references from other modules). */
  async exists(db: Queryable, kind: ReferenceKind, code: string): Promise<boolean> {
    const rows = await db`
      SELECT 1 FROM ${db(`ref.${kind}`)} t
      JOIN ref.taxonomy_versions v ON v.id = t.version_id AND v.status = 'published'
      WHERE t.code = ${code}`;
    return rows.length > 0;
  }

  /** Names for a set of codes in the published version (codes missing from it are left out). */
  async byCodes(db: Queryable, kind: ReferenceKind, codes: string[]): Promise<ReferenceItem[]> {
    if (codes.length === 0) return [];
    const rows = await db<{ code: string; name_ar: string; name_en: string | null }[]>`
      SELECT t.code, t.name_ar, t.name_en FROM ${db(`ref.${kind}`)} t
      JOIN ref.taxonomy_versions v ON v.id = t.version_id AND v.status = 'published'
      WHERE t.code = ANY(${codes})`;
    return rows.map((r) => ({ code: r.code, nameAr: r.name_ar, nameEn: r.name_en }));
  }

  /** Every skill of the published version, ordered by code, with the version code (null if none). */
  async publishedSkills(
    db: Queryable,
  ): Promise<{ version: string; skills: ReferenceItem[] } | null> {
    const [v] = await db<{ id: number; code: string }[]>`
      SELECT id, code FROM ref.taxonomy_versions WHERE status = 'published'`;
    if (!v) return null;
    const rows = await db<{ code: string; name_ar: string; name_en: string | null }[]>`
      SELECT code, name_ar, name_en FROM ref.skills WHERE version_id = ${v.id} ORDER BY code`;
    return {
      version: v.code,
      skills: rows.map((r) => ({ code: r.code, nameAr: r.name_ar, nameEn: r.name_en })),
    };
  }

  async occupation(db: Queryable, code: string): Promise<OccupationDetail | null> {
    const [o] = await db<
      {
        code: string;
        name_ar: string;
        name_en: string | null;
        family_code: string;
        family_ar: string;
        family_en: string | null;
      }[]
    >`
      SELECT o.code, o.name_ar, o.name_en, o.family_code, f.name_ar AS family_ar, f.name_en AS family_en
      FROM ref.occupations o
      JOIN ref.taxonomy_versions v ON v.id = o.version_id AND v.status = 'published'
      JOIN ref.job_families f ON f.version_id = o.version_id AND f.code = o.family_code
      WHERE o.code = ${code}`;
    if (!o) return null;
    const [l] = await db<
      {
        ratio_percent: string | null;
        establishment_threshold: number | null;
        effective_date: string;
        source: string;
        source_updated: string;
      }[]
    >`
      SELECT l.ratio_percent, l.establishment_threshold, l.effective_date::text, l.source,
        l.source_updated::text
      FROM ref.localization_decisions l
      JOIN ref.taxonomy_versions v ON v.id = l.version_id AND v.status = 'published'
      WHERE l.occupation_code = ${code}
        AND l.effective_date <= (now() AT TIME ZONE 'Asia/Riyadh')::date
      ORDER BY l.effective_date DESC LIMIT 1`;
    return {
      code: o.code,
      nameAr: o.name_ar,
      nameEn: o.name_en,
      familyCode: o.family_code,
      familyNameAr: o.family_ar,
      familyNameEn: o.family_en,
      localization: l
        ? {
            ratioPercent: l.ratio_percent === null ? null : Number(l.ratio_percent),
            establishmentThreshold: l.establishment_threshold,
            effectiveDate: l.effective_date,
            source: l.source,
            sourceUpdated: l.source_updated,
            guidanceOnly: true,
          }
        : null,
    };
  }
}
