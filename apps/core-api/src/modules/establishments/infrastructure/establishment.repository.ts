import type { Tx } from '../../../db/database';
import type { Establishment, EstablishmentStatus, RegistrationData } from '../domain/establishment';

interface Row {
  id: string;
  name_ar: string;
  name_en: string | null;
  status: EstablishmentStatus;
  cr_number: string | null;
  economic_activity_code: string | null;
  size_band: string | null;
  city: string | null;
  contact_name: string | null;
  contact_email: string | null;
  status_reason: string | null;
  submitted_at: Date | null;
  activated_at: Date | null;
  created_at: Date;
}

const COLUMNS: Record<keyof RegistrationData, string> = {
  nameAr: 'name_ar',
  nameEn: 'name_en',
  crNumber: 'cr_number',
  economicActivityCode: 'economic_activity_code',
  sizeBand: 'size_band',
  city: 'city',
  contactName: 'contact_name',
  contactEmail: 'contact_email',
};

function map(r: Row): Establishment {
  return {
    id: r.id,
    nameAr: r.name_ar,
    nameEn: r.name_en,
    status: r.status,
    crNumber: r.cr_number,
    economicActivityCode: r.economic_activity_code,
    sizeBand: r.size_band,
    city: r.city,
    contactName: r.contact_name,
    contactEmail: r.contact_email,
    statusReason: r.status_reason,
    submittedAt: r.submitted_at,
    activatedAt: r.activated_at,
    createdAt: r.created_at,
  };
}

/** Every query runs inside withContext: row-level security decides which establishments exist. */
export class EstablishmentRepository {
  async findById(tx: Tx, id: string, forUpdate = false): Promise<Establishment | null> {
    const rows = await tx<Row[]>`SELECT * FROM core.establishments WHERE id = ${id}
      ${forUpdate ? tx`FOR UPDATE` : tx``}`;
    return rows[0] ? map(rows[0]) : null;
  }

  async list(tx: Tx, status?: EstablishmentStatus): Promise<Establishment[]> {
    const rows = await tx<Row[]>`SELECT * FROM core.establishments
      ${status ? tx`WHERE status = ${status}` : tx``}
      ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 200`;
    return rows.map(map);
  }

  async create(
    tx: Tx,
    nameAr: string,
    nameEn: string | null,
    by: string | null,
  ): Promise<Establishment> {
    const [r] = await tx<
      Row[]
    >`INSERT INTO core.establishments (name_ar, name_en, status, created_by)
      VALUES (${nameAr}, ${nameEn}, 'draft', ${by}) RETURNING *`;
    return map(r!);
  }

  async update(tx: Tx, id: string, patch: Partial<RegistrationData>): Promise<Establishment> {
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch))
      values[COLUMNS[k as keyof RegistrationData]] = typeof v === 'string' ? v.trim() : v;
    const [r] = await tx<Row[]>`UPDATE core.establishments SET ${tx(values)}, updated_at = now()
      WHERE id = ${id} RETURNING *`;
    return map(r!);
  }

  async setStatus(
    tx: Tx,
    id: string,
    to: EstablishmentStatus,
    reason: string | null,
  ): Promise<Establishment> {
    const [r] = await tx<Row[]>`UPDATE core.establishments SET status = ${to},
        status_reason = ${reason},
        submitted_at = CASE WHEN ${to} = 'pending' THEN now() ELSE submitted_at END,
        activated_at = CASE WHEN ${to} = 'active' THEN now() ELSE activated_at END
      WHERE id = ${id} RETURNING *`;
    return map(r!);
  }

  async duplicateCrCount(tx: Tx, id: string, cr: string | null): Promise<number> {
    if (!cr) return 0;
    const [r] = await tx<
      { n: number }[]
    >`SELECT core.establishment_cr_duplicates(${id}, ${cr}) AS n`;
    return r!.n;
  }
}
