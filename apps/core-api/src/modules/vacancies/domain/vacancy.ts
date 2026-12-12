/**
 * M04 vacancy (T-04-10, T-04-11). The vacancy file is the employer's central object (doc 17 §5.1):
 * structured fields, a classification card and skills that the employer confirms, and a lifecycle
 * draft → published → paused → closed (C3.3). A vacancy is ready for matching only when it is published
 * and confirmed (C3.5); it is published only when its establishment is active (BR-06, C3.2).
 */
export const VACANCY_STATUSES = ['draft', 'published', 'paused', 'closed'] as const;
export type VacancyStatus = (typeof VACANCY_STATUSES)[number];
export type VacancyAction = 'publish' | 'pause' | 'resume' | 'close';

export interface VacancyTransition {
  from: VacancyStatus;
  action: VacancyAction;
  to: VacancyStatus;
  /** Publishing and resuming check the establishment and the confirmation. */
  guarded: boolean;
  reasonRequired: boolean;
}

/** The whole lifecycle as data; migration 0008 enforces the same pairs and the publish guard. */
export const VACANCY_TRANSITIONS: readonly VacancyTransition[] = [
  { from: 'draft', action: 'publish', to: 'published', guarded: true, reasonRequired: false },
  { from: 'published', action: 'pause', to: 'paused', guarded: false, reasonRequired: false },
  { from: 'paused', action: 'resume', to: 'published', guarded: true, reasonRequired: false },
  { from: 'published', action: 'close', to: 'closed', guarded: false, reasonRequired: true },
  { from: 'paused', action: 'close', to: 'closed', guarded: false, reasonRequired: true },
];

export function findVacancyTransition(
  from: VacancyStatus,
  action: VacancyAction,
): VacancyTransition | undefined {
  return VACANCY_TRANSITIONS.find((t) => t.from === from && t.action === action);
}

export const EDITABLE_VACANCY_STATUSES: readonly VacancyStatus[] = ['draft', 'published', 'paused'];

/**
 * Lists and thresholds the sources name but do not define. Provisional configuration (doc 16 rule:
 * never hard-code an open point); the Client confirms the values.
 */
export interface VacancySettings {
  contractTypes: string[];
  qualificationLevels: string[];
  languageLevels: string[];
  descriptionMinLength: number;
  /** Level on the classification card derived from minimum years of experience, ascending. */
  levelBands: Array<{ code: string; minYears: number }>;
  /** OD-15 / doc 19 §10: HR officers see vacancies assigned to them, or all of the establishment's. */
  hrScope: 'assigned' | 'all';
}

export interface VacancyFields {
  title: string;
  description: string;
  city: string | null;
  contractType: string | null;
  experienceMin: number | null;
  experienceMax: number | null;
  qualificationLevel: string | null;
  qualificationField: string | null;
  languages: Array<{ code: string; level: string }>;
}

export const VACANCY_FIELDS = [
  'title',
  'description',
  'city',
  'contractType',
  'experienceMin',
  'experienceMax',
  'qualificationLevel',
  'qualificationField',
  'languages',
] as const satisfies readonly (keyof VacancyFields)[];

/** Fields whose change invalidates the employer's confirmation (the skills were read from them). */
export const CONFIRMATION_SENSITIVE: readonly (keyof VacancyFields)[] = ['title', 'description'];

const text = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max;
const years = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 50;
const LANG = /^[a-z]{2,3}$/;

export function validateVacancyPatch(p: Record<string, unknown>, s: VacancySettings): string[] {
  const out: string[] = [];
  for (const k of Object.keys(p))
    if (!(VACANCY_FIELDS as readonly string[]).includes(k)) out.push(`${k} is not editable`);
  const optional = (k: string, ok: (v: unknown) => boolean) => {
    if (k in p && p[k] !== null && !ok(p[k])) out.push(`${k} is invalid`);
  };
  if ('title' in p && !text(p.title, 200)) out.push('title is invalid');
  if ('description' in p && (typeof p.description !== 'string' || p.description.length > 20000))
    out.push('description is invalid');
  optional('city', (v) => text(v, 100));
  optional('contractType', (v) => typeof v === 'string' && s.contractTypes.includes(v));
  optional('experienceMin', years);
  optional('experienceMax', years);
  optional('qualificationLevel', (v) => typeof v === 'string' && s.qualificationLevels.includes(v));
  optional('qualificationField', (v) => text(v, 200));
  if ('languages' in p) {
    const l = p.languages;
    const ok =
      Array.isArray(l) &&
      l.length <= 10 &&
      l.every(
        (x: { code?: unknown; level?: unknown } | null) =>
          !!x &&
          typeof x.code === 'string' &&
          LANG.test(x.code) &&
          typeof x.level === 'string' &&
          s.languageLevels.includes(x.level),
      ) &&
      new Set(l.map((x: { code: string }) => x.code)).size === l.length;
    if (!ok) out.push('languages is invalid');
  }
  if (
    typeof p.experienceMin === 'number' &&
    typeof p.experienceMax === 'number' &&
    p.experienceMin > p.experienceMax
  )
    out.push('experienceMin must not exceed experienceMax');
  return out;
}

/** EM-05 required fields before publishing. */
export function missingForPublication(f: VacancyFields, s: VacancySettings): string[] {
  const out: string[] = [];
  if (!f.title.trim()) out.push('title');
  if (f.description.trim().length < s.descriptionMinLength) out.push('description');
  if (!f.city) out.push('city');
  if (!f.contractType) out.push('contractType');
  if (f.experienceMin === null) out.push('experienceMin');
  return out;
}

export function deriveLevel(experienceMin: number | null, s: VacancySettings): string | null {
  if (experienceMin === null) return null;
  let level: string | null = null;
  for (const b of [...s.levelBands].sort((a, b) => a.minYears - b.minYears))
    if (experienceMin >= b.minYears) level = b.code;
  return level;
}

export type ImportanceLevel = 'required' | 'preferred';
export interface VacancySkillInput {
  code: string;
  importance: ImportanceLevel;
  source: 'extracted' | 'added';
  evidence?: string | null;
}

export function validateSkills(list: unknown): string[] {
  if (!Array.isArray(list)) return ['skills must be a list'];
  if (list.length > 40) return ['at most 40 skills'];
  const out: string[] = [];
  const seen = new Set<string>();
  list.forEach((s: Partial<VacancySkillInput> | null, i) => {
    if (!s || typeof s !== 'object') return void out.push(`skills[${i}] must be an object`);
    if (typeof s.code !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(s.code))
      out.push(`skills[${i}].code is invalid`);
    else if (seen.has(s.code)) out.push(`skills[${i}].code is duplicated`);
    else seen.add(s.code);
    if (s.importance !== 'required' && s.importance !== 'preferred')
      out.push(`skills[${i}].importance is invalid`);
    if (s.source !== 'extracted' && s.source !== 'added')
      out.push(`skills[${i}].source is invalid`);
    if (s.evidence != null && (typeof s.evidence !== 'string' || s.evidence.length > 500))
      out.push(`skills[${i}].evidence is invalid`);
  });
  return out;
}

/** Reasons the vacancy is not ready for matching, in the order the employer can fix them (EM-07). */
export type ReadinessGap =
  | 'establishment_not_active'
  | 'fields_incomplete'
  | 'occupation_missing'
  | 'required_skill_missing'
  | 'not_confirmed'
  | 'not_published';

export function readinessGaps(input: {
  establishmentActive: boolean;
  fieldsMissing: string[];
  occupationCode: string | null;
  requiredSkills: number;
  confirmed: boolean;
  status: VacancyStatus;
}): ReadinessGap[] {
  const gaps: ReadinessGap[] = [];
  if (!input.establishmentActive) gaps.push('establishment_not_active');
  if (input.fieldsMissing.length) gaps.push('fields_incomplete');
  if (!input.occupationCode) gaps.push('occupation_missing');
  if (input.requiredSkills === 0) gaps.push('required_skill_missing');
  if (!input.confirmed) gaps.push('not_confirmed');
  if (input.status !== 'published') gaps.push('not_published');
  return gaps;
}
