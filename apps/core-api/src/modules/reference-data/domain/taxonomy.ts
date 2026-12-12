/**
 * M05 reference data (T-04-03, T-04-04). A taxonomy version is imported whole and published whole, so
 * every vacancy, profile and match points at one consistent set of codes. Which taxonomy is the real one
 * is OD-06 (open): the shape below holds any taxonomy; the repository ships a development sample only.
 */
export interface NamedEntry {
  code: string;
  nameAr: string;
  nameEn?: string | null;
}

export interface OccupationEntry extends NamedEntry {
  familyCode: string;
}

export interface SkillEntry extends NamedEntry {
  familyCode?: string | null;
}

/** C3.7: guidance shown to employers with its source and update date; never a filter or a score input. */
export interface LocalizationDecisionEntry {
  occupationCode: string;
  ratioPercent?: number | null;
  establishmentThreshold?: number | null;
  effectiveDate: string;
  source: string;
  sourceUpdated: string;
}

export interface TaxonomyDataset {
  version: { code: string; label: string; source: string; sample: boolean };
  jobFamilies: NamedEntry[];
  occupations: OccupationEntry[];
  skills: SkillEntry[];
  economicActivities: NamedEntry[];
  localizationDecisions?: LocalizationDecisionEntry[];
}

const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(s: unknown): boolean {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

function text(v: unknown, max = 200): boolean {
  return typeof v === 'string' && v.trim() !== '' && v.length <= max;
}

function checkNamed(list: unknown, kind: string, out: string[]): Set<string> {
  const codes = new Set<string>();
  if (!Array.isArray(list)) {
    out.push(`${kind} must be a list`);
    return codes;
  }
  list.forEach((e: Partial<NamedEntry> | null, i) => {
    const at = `${kind}[${i}]`;
    if (!e || typeof e !== 'object') return void out.push(`${at} must be an object`);
    if (typeof e.code !== 'string' || !CODE.test(e.code)) out.push(`${at}.code is invalid`);
    else if (codes.has(e.code)) out.push(`${at}.code ${e.code} is duplicated`);
    else codes.add(e.code);
    if (!text(e.nameAr)) out.push(`${at}.nameAr is required`);
    if (e.nameEn != null && !text(e.nameEn)) out.push(`${at}.nameEn is invalid`);
  });
  return codes;
}

/** Every problem in the dataset, so an import fails once with the full list (nothing is half-written). */
export function validateDataset(d: unknown): string[] {
  const out: string[] = [];
  if (!d || typeof d !== 'object') return ['dataset must be an object'];
  const ds = d as Partial<TaxonomyDataset>;
  const v = ds.version;
  if (!v || typeof v !== 'object') out.push('version is required');
  else {
    if (typeof v.code !== 'string' || !CODE.test(v.code)) out.push('version.code is invalid');
    if (!text(v.label)) out.push('version.label is required');
    if (!text(v.source, 500)) out.push('version.source is required');
    if (typeof v.sample !== 'boolean') out.push('version.sample must be true or false');
  }
  const families = checkNamed(ds.jobFamilies, 'jobFamilies', out);
  const occupations = checkNamed(ds.occupations, 'occupations', out);
  checkNamed(ds.skills, 'skills', out);
  checkNamed(ds.economicActivities, 'economicActivities', out);
  if (families.size === 0) out.push('jobFamilies must not be empty');
  (Array.isArray(ds.occupations) ? ds.occupations : []).forEach((o, i) => {
    if (o && !families.has(o.familyCode)) out.push(`occupations[${i}].familyCode is unknown`);
  });
  (Array.isArray(ds.skills) ? ds.skills : []).forEach((s, i) => {
    if (s && s.familyCode != null && !families.has(s.familyCode))
      out.push(`skills[${i}].familyCode is unknown`);
  });
  const decisions = ds.localizationDecisions ?? [];
  if (!Array.isArray(decisions)) out.push('localizationDecisions must be a list');
  else
    decisions.forEach((l: Partial<LocalizationDecisionEntry> | null, i) => {
      const at = `localizationDecisions[${i}]`;
      if (!l || typeof l !== 'object') return void out.push(`${at} must be an object`);
      if (!occupations.has(l.occupationCode ?? '')) out.push(`${at}.occupationCode is unknown`);
      if (l.ratioPercent != null && !(l.ratioPercent >= 0 && l.ratioPercent <= 100))
        out.push(`${at}.ratioPercent must be between 0 and 100`);
      if (
        l.establishmentThreshold != null &&
        !(Number.isInteger(l.establishmentThreshold) && l.establishmentThreshold >= 0)
      )
        out.push(`${at}.establishmentThreshold must be a whole number`);
      if (!isDate(l.effectiveDate)) out.push(`${at}.effectiveDate is not a date`);
      if (!isDate(l.sourceUpdated)) out.push(`${at}.sourceUpdated is not a date`);
      if (!text(l.source, 500)) out.push(`${at}.source is required`);
    });
  return out;
}

export function datasetCounts(d: TaxonomyDataset): Record<string, number> {
  return {
    jobFamilies: d.jobFamilies.length,
    occupations: d.occupations.length,
    skills: d.skills.length,
    economicActivities: d.economicActivities.length,
    localizationDecisions: d.localizationDecisions?.length ?? 0,
  };
}
