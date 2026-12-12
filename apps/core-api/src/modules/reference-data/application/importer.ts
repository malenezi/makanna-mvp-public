import { addToOutbox } from '../../../common/outbox/outbox';
import type { Sql, Tx } from '../../../db/database';
import { AuditWriter } from '../../audit';
import { type TaxonomyDataset, datasetCounts, validateDataset } from '../domain/taxonomy';

export class InvalidDatasetError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid reference dataset:\n- ${problems.join('\n- ')}`);
  }
}

export interface ImportResult {
  versionId: number;
  code: string;
  published: boolean;
  counts: Record<string, number>;
}

const SYSTEM = { id: null, role: 'system' } as const;

/**
 * Imports one taxonomy version in a single transaction on the owner connection (the application role
 * can only read `ref`). Publishing retires the current version in the same transaction, so readers see
 * either the old version or the new one, never a mix. Both steps are audited (BR-08).
 */
export class ReferenceImporter {
  constructor(private readonly audit = new AuditWriter()) {}

  async import(sql: Sql, input: unknown, opts: { publish: boolean }): Promise<ImportResult> {
    const problems = validateDataset(input);
    if (problems.length) throw new InvalidDatasetError(problems);
    const d = input as TaxonomyDataset;
    return (await sql.begin(async (tx) => {
      const [existing] = await tx<
        { id: number }[]
      >`SELECT id FROM ref.taxonomy_versions WHERE code = ${d.version.code}`;
      if (existing) throw new InvalidDatasetError([`version ${d.version.code} already exists`]);
      const [v] = await tx<{ id: number }[]>`
        INSERT INTO ref.taxonomy_versions (code, label, source, sample)
        VALUES (${d.version.code}, ${d.version.label}, ${d.version.source}, ${d.version.sample})
        RETURNING id`;
      const id = v!.id;
      const named = (rows: { code: string; nameAr: string; nameEn?: string | null }[]) =>
        rows.map((r) => ({
          version_id: id,
          code: r.code,
          name_ar: r.nameAr.trim(),
          name_en: r.nameEn?.trim() ?? null,
        }));
      await tx`INSERT INTO ref.job_families ${tx(named(d.jobFamilies))}`;
      if (d.occupations.length)
        await tx`INSERT INTO ref.occupations ${tx(
          d.occupations.map((o, i) => ({ ...named(d.occupations)[i]!, family_code: o.familyCode })),
        )}`;
      if (d.skills.length)
        await tx`INSERT INTO ref.skills ${tx(
          d.skills.map((s, i) => ({ ...named(d.skills)[i]!, family_code: s.familyCode ?? null })),
        )}`;
      if (d.economicActivities.length)
        await tx`INSERT INTO ref.economic_activities ${tx(named(d.economicActivities))}`;
      const decisions = d.localizationDecisions ?? [];
      if (decisions.length)
        await tx`INSERT INTO ref.localization_decisions ${tx(
          decisions.map((l) => ({
            version_id: id,
            occupation_code: l.occupationCode,
            ratio_percent: l.ratioPercent ?? null,
            establishment_threshold: l.establishmentThreshold ?? null,
            effective_date: l.effectiveDate,
            source: l.source,
            source_updated: l.sourceUpdated,
          })),
        )}`;
      const counts = datasetCounts(d);
      await this.audit.write(tx, {
        actor: SYSTEM,
        action: 'taxonomy.version_imported',
        entity: { type: 'taxonomy_version', id: String(id) },
        payload: { versionCode: d.version.code, sample: d.version.sample, counts },
      });
      if (opts.publish) await this.publishIn(tx, id, d.version.code);
      return { versionId: id, code: d.version.code, published: opts.publish, counts };
    })) as ImportResult;
  }

  /**
   * Publishes an imported draft version and retires the current one. A retired version can be published
   * again, which is how an administrator rolls back a bad import.
   */
  async publish(sql: Sql, code: string): Promise<void> {
    await sql.begin(async (tx) => {
      const [v] = await tx<
        { id: number; status: string }[]
      >`SELECT id, status FROM ref.taxonomy_versions WHERE code = ${code} FOR UPDATE`;
      if (!v) throw new InvalidDatasetError([`version ${code} does not exist`]);
      if (v.status === 'published')
        throw new InvalidDatasetError([`version ${code} is ${v.status}`]);
      await this.publishIn(tx, v.id, code);
    });
  }

  private async publishIn(tx: Tx, id: number, code: string): Promise<void> {
    const retired = await tx<{ id: number; code: string }[]>`
      UPDATE ref.taxonomy_versions SET status = 'retired'
      WHERE status = 'published' RETURNING id, code`;
    await tx`UPDATE ref.taxonomy_versions SET status = 'published', published_at = now() WHERE id = ${id}`;
    const previous = retired[0]?.code ?? null;
    await this.audit.write(tx, {
      actor: SYSTEM,
      action: 'taxonomy.version_published',
      entity: { type: 'taxonomy_version', id: String(id) },
      payload: { versionCode: code, previous },
    });
    await addToOutbox(tx, {
      topic: 'taxonomy.version_published',
      payload: { versionId: id, code, previous },
    });
  }
}
