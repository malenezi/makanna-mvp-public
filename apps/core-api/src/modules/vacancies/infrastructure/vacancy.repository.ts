import type { Tx } from '../../../db/database';
import type {
  VacancyFields,
  VacancySkillInput,
  VacancyStatus,
  ImportanceLevel,
} from '../domain/vacancy';

export interface VacancyRecord extends VacancyFields {
  id: string;
  establishmentId: string;
  createdBy: string;
  assignedTo: string | null;
  status: VacancyStatus;
  closeReason: string | null;
  confirmedAt: Date | null;
  publishedAt: Date | null;
  closedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClassificationRecord {
  occupationCode: string | null;
  suggestedOccupationCode: string | null;
  jobFamilyCode: string | null;
  taxonomyVersion: string;
}

export interface SkillRecord {
  code: string;
  importance: ImportanceLevel;
  source: 'extracted' | 'added';
  evidence: string | null;
}

export interface HistoryRecord {
  fromStatus: VacancyStatus | null;
  toStatus: VacancyStatus;
  reason: string | null;
  actorRole: string;
  occurredAt: Date;
}

interface Row {
  id: string;
  establishment_id: string;
  created_by: string;
  assigned_to: string | null;
  title: string;
  description: string;
  city: string | null;
  contract_type: string | null;
  experience_min: number | null;
  experience_max: number | null;
  qualification_level: string | null;
  qualification_field: string | null;
  languages: Array<{ code: string; level: string }>;
  status: VacancyStatus;
  close_reason: string | null;
  confirmed_at: Date | null;
  published_at: Date | null;
  closed_at: Date | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

const COLUMNS: Record<keyof VacancyFields, string> = {
  title: 'title',
  description: 'description',
  city: 'city',
  contractType: 'contract_type',
  experienceMin: 'experience_min',
  experienceMax: 'experience_max',
  qualificationLevel: 'qualification_level',
  qualificationField: 'qualification_field',
  languages: 'languages',
};

const map = (r: Row): VacancyRecord => ({
  id: r.id,
  establishmentId: r.establishment_id,
  createdBy: r.created_by,
  assignedTo: r.assigned_to,
  title: r.title,
  description: r.description,
  city: r.city,
  contractType: r.contract_type,
  experienceMin: r.experience_min,
  experienceMax: r.experience_max,
  qualificationLevel: r.qualification_level,
  qualificationField: r.qualification_field,
  languages: r.languages,
  status: r.status,
  closeReason: r.close_reason,
  confirmedAt: r.confirmed_at,
  publishedAt: r.published_at,
  closedAt: r.closed_at,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Scope filter for HR officers who see only assigned vacancies (OD-15); null means no extra filter. */
export type Scope = { userId: string } | null;

/** All queries run inside withContext: row-level security confines them to the caller's establishment. */
export class VacancyRepository {
  private scope(tx: Tx, scope: Scope) {
    return scope ? tx`AND (assigned_to = ${scope.userId} OR created_by = ${scope.userId})` : tx``;
  }

  async create(
    tx: Tx,
    establishmentId: string,
    by: string,
    assignedTo: string | null,
    fields: Partial<VacancyFields>,
  ): Promise<VacancyRecord> {
    const values: Record<string, unknown> = {
      establishment_id: establishmentId,
      created_by: by,
      assigned_to: assignedTo,
    };
    for (const [k, v] of Object.entries(fields))
      values[COLUMNS[k as keyof VacancyFields]] = k === 'languages' ? tx.json(v as never) : v;
    const [r] = await tx<Row[]>`INSERT INTO core.vacancies ${tx(values)} RETURNING *`;
    return map(r!);
  }

  async find(tx: Tx, id: string, scope: Scope, forUpdate = false): Promise<VacancyRecord | null> {
    const rows = await tx<
      Row[]
    >`SELECT * FROM core.vacancies WHERE id = ${id} ${this.scope(tx, scope)}
      ${forUpdate ? tx`FOR UPDATE` : tx``}`;
    return rows[0] ? map(rows[0]) : null;
  }

  async list(tx: Tx, scope: Scope, status?: VacancyStatus) {
    const rows = await tx<(Row & { occupation_code: string | null; required_skills: number })[]>`
      SELECT v.*, c.occupation_code,
        (SELECT count(*)::int FROM core.vacancy_skills s
          WHERE s.vacancy_id = v.id AND s.importance = 'required') AS required_skills
      FROM core.vacancies v LEFT JOIN core.vacancy_classifications c ON c.vacancy_id = v.id
      WHERE true ${status ? tx`AND v.status = ${status}` : tx``}
        ${scope ? tx`AND (v.assigned_to = ${scope.userId} OR v.created_by = ${scope.userId})` : tx``}
      ORDER BY v.updated_at DESC LIMIT 200`;
    return rows.map((r) => ({
      ...map(r),
      occupationCode: r.occupation_code,
      requiredSkills: r.required_skills,
    }));
  }

  async update(tx: Tx, id: string, patch: Partial<VacancyFields>, clearConfirmation: boolean) {
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch))
      values[COLUMNS[k as keyof VacancyFields]] =
        k === 'languages' ? tx.json(v as never) : typeof v === 'string' ? v.trim() : v;
    const [r] = await tx<Row[]>`UPDATE core.vacancies SET ${tx(values)}, version = version + 1
      ${clearConfirmation ? tx`, confirmed_at = NULL, confirmed_by = NULL` : tx``}
      WHERE id = ${id} RETURNING *`;
    return map(r!);
  }

  async clearConfirmation(tx: Tx, id: string): Promise<void> {
    await tx`UPDATE core.vacancies SET confirmed_at = NULL, confirmed_by = NULL, version = version + 1
      WHERE id = ${id}`;
  }

  async confirm(tx: Tx, id: string, by: string | null): Promise<VacancyRecord> {
    const [r] = await tx<Row[]>`UPDATE core.vacancies
      SET confirmed_at = now(), confirmed_by = ${by}, version = version + 1 WHERE id = ${id} RETURNING *`;
    return map(r!);
  }

  async setStatus(tx: Tx, id: string, to: VacancyStatus, reason: string | null) {
    const [r] = await tx<Row[]>`UPDATE core.vacancies SET status = ${to}, version = version + 1,
        close_reason = CASE WHEN ${to} = 'closed' THEN ${reason} ELSE close_reason END,
        published_at = CASE WHEN ${to} = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
        closed_at = CASE WHEN ${to} = 'closed' THEN now() ELSE closed_at END
      WHERE id = ${id} RETURNING *`;
    return map(r!);
  }

  async addHistory(
    tx: Tx,
    v: { id: string; establishmentId: string },
    from: VacancyStatus | null,
    to: VacancyStatus,
    reason: string | null,
    actor: { id: string | null; role: string },
  ): Promise<void> {
    await tx`INSERT INTO core.vacancy_status_history
        (vacancy_id, establishment_id, from_status, to_status, reason, actor_id, actor_role)
      VALUES (${v.id}, ${v.establishmentId}, ${from}, ${to}, ${reason}, ${actor.id}, ${actor.role})`;
  }

  async history(tx: Tx, id: string): Promise<HistoryRecord[]> {
    const rows = await tx<
      {
        from_status: VacancyStatus | null;
        to_status: VacancyStatus;
        reason: string | null;
        actor_role: string;
        occurred_at: Date;
      }[]
    >`SELECT from_status, to_status, reason, actor_role, occurred_at FROM core.vacancy_status_history
      WHERE vacancy_id = ${id} ORDER BY occurred_at, id`;
    return rows.map((r) => ({
      fromStatus: r.from_status,
      toStatus: r.to_status,
      reason: r.reason,
      actorRole: r.actor_role,
      occurredAt: r.occurred_at,
    }));
  }

  async classification(tx: Tx, id: string): Promise<ClassificationRecord | null> {
    const [r] = await tx<
      {
        occupation_code: string | null;
        suggested_occupation_code: string | null;
        job_family_code: string | null;
        taxonomy_version: string;
      }[]
    >`SELECT occupation_code, suggested_occupation_code, job_family_code, taxonomy_version
      FROM core.vacancy_classifications WHERE vacancy_id = ${id}`;
    return r
      ? {
          occupationCode: r.occupation_code,
          suggestedOccupationCode: r.suggested_occupation_code,
          jobFamilyCode: r.job_family_code,
          taxonomyVersion: r.taxonomy_version,
        }
      : null;
  }

  async setClassification(
    tx: Tx,
    v: { id: string; establishmentId: string },
    occupationCode: string,
    jobFamilyCode: string,
    taxonomyVersion: string,
  ): Promise<void> {
    await tx`INSERT INTO core.vacancy_classifications
        (vacancy_id, establishment_id, occupation_code, job_family_code, taxonomy_version)
      VALUES (${v.id}, ${v.establishmentId}, ${occupationCode}, ${jobFamilyCode}, ${taxonomyVersion})
      ON CONFLICT (vacancy_id) DO UPDATE SET occupation_code = EXCLUDED.occupation_code,
        job_family_code = EXCLUDED.job_family_code, taxonomy_version = EXCLUDED.taxonomy_version,
        updated_at = now()`;
  }

  async skills(tx: Tx, id: string): Promise<SkillRecord[]> {
    const rows = await tx<
      {
        skill_code: string;
        importance: ImportanceLevel;
        source: 'extracted' | 'added';
        evidence: string | null;
      }[]
    >`SELECT skill_code, importance, source, evidence FROM core.vacancy_skills WHERE vacancy_id = ${id}
      ORDER BY importance = 'required' DESC, skill_code`;
    return rows.map((r) => ({
      code: r.skill_code,
      importance: r.importance,
      source: r.source,
      evidence: r.evidence,
    }));
  }

  async replaceSkills(
    tx: Tx,
    v: { id: string; establishmentId: string },
    skills: VacancySkillInput[],
  ): Promise<void> {
    await tx`DELETE FROM core.vacancy_skills WHERE vacancy_id = ${v.id}`;
    if (skills.length)
      await tx`INSERT INTO core.vacancy_skills ${tx(
        skills.map((s) => ({
          vacancy_id: v.id,
          establishment_id: v.establishmentId,
          skill_code: s.code,
          importance: s.importance,
          source: s.source,
          evidence: s.evidence?.trim() || null,
        })),
      )}`;
  }
}
