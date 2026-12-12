/**
 * M03 seeker profile (T-04-07, T-04-09, C2.1, C2.5). Manual entry (SK-03) and skills with provenance
 * (SK-05). No protected attribute is collected. The lists (contract types, qualification and language
 * levels) are the same provisional configuration the vacancy editor uses.
 */
export interface ProfileSettings {
  contractTypes: string[];
  qualificationLevels: string[];
  languageLevels: string[];
}

export const PROFILE_FIELDS = [
  'fullName',
  'email',
  'city',
  'preferredCities',
  'preferredContractTypes',
  'languages',
] as const;

const text = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LANG = /^[a-z]{2,3}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validateProfilePatch(p: Record<string, unknown>, s: ProfileSettings): string[] {
  const out: string[] = [];
  for (const k of Object.keys(p))
    if (!(PROFILE_FIELDS as readonly string[]).includes(k)) out.push(`${k} is not editable`);
  const optional = (k: string, ok: (v: unknown) => boolean) => {
    if (k in p && p[k] !== null && !ok(p[k])) out.push(`${k} is invalid`);
  };
  optional('fullName', (v) => text(v, 200));
  optional('email', (v) => typeof v === 'string' && v.length <= 254 && EMAIL.test(v));
  optional('city', (v) => text(v, 100));
  if ('preferredCities' in p) {
    const v = p.preferredCities;
    if (!Array.isArray(v) || v.length > 10 || !v.every((c) => text(c, 100)))
      out.push('preferredCities is invalid');
  }
  if ('preferredContractTypes' in p) {
    const v = p.preferredContractTypes;
    if (!Array.isArray(v) || !v.every((c) => typeof c === 'string' && s.contractTypes.includes(c)))
      out.push('preferredContractTypes is invalid');
  }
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
  return out;
}

export interface ExperienceInput {
  title: string;
  employerName?: string | null;
  start: string; // YYYY-MM
  end?: string | null; // YYYY-MM
  current?: boolean;
  description?: string | null;
}

export function validateExperience(e: Partial<ExperienceInput> | null): string[] {
  if (!e || typeof e !== 'object') return ['body must be an object'];
  const out: string[] = [];
  if (!text(e.title, 200)) out.push('title is required');
  if (e.employerName != null && !text(e.employerName, 200)) out.push('employerName is invalid');
  if (typeof e.start !== 'string' || !MONTH.test(e.start)) out.push('start must be YYYY-MM');
  if (e.end != null && (typeof e.end !== 'string' || !MONTH.test(e.end)))
    out.push('end must be YYYY-MM');
  if (e.current != null && typeof e.current !== 'boolean')
    out.push('current must be true or false');
  if (e.current && e.end != null) out.push('a current position has no end');
  if (typeof e.start === 'string' && typeof e.end === 'string' && e.end < e.start)
    out.push('end must not be before start');
  if (e.description != null && (typeof e.description !== 'string' || e.description.length > 4000))
    out.push('description is invalid');
  return out;
}

export interface QualificationInput {
  level: string;
  field?: string | null;
  institution?: string | null;
  year?: number | null;
}

export function validateQualification(
  q: Partial<QualificationInput> | null,
  s: ProfileSettings,
): string[] {
  if (!q || typeof q !== 'object') return ['body must be an object'];
  const out: string[] = [];
  if (typeof q.level !== 'string' || !s.qualificationLevels.includes(q.level))
    out.push('level is invalid');
  if (q.field != null && !text(q.field, 200)) out.push('field is invalid');
  if (q.institution != null && !text(q.institution, 200)) out.push('institution is invalid');
  if (q.year != null && !(Number.isInteger(q.year) && q.year >= 1950 && q.year <= 2100))
    out.push('year is invalid');
  return out;
}

export function validateSkillCodes(list: unknown): string[] {
  if (!Array.isArray(list)) return ['skills must be a list'];
  if (list.length > 60) return ['at most 60 skills'];
  const out: string[] = [];
  const seen = new Set<string>();
  list.forEach((c, i) => {
    if (typeof c !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(c))
      out.push(`skills[${i}] is invalid`);
    else if (seen.has(c)) out.push(`skills[${i}] is duplicated`);
    else seen.add(c);
  });
  return out;
}

/** Why the profile is not yet match-eligible (SK-02 «جاهزية الملف»). */
export type ProfileGap =
  'no_confirmed_skills' | 'matching_consent_missing' | 'experience_or_qualification_missing';

export function profileGaps(i: {
  skills: number;
  skillsConfirmed: boolean;
  matchingConsent: boolean;
  experiences: number;
  qualifications: number;
}): { eligible: boolean; gaps: ProfileGap[] } {
  const gaps: ProfileGap[] = [];
  if (i.skills === 0 || !i.skillsConfirmed) gaps.push('no_confirmed_skills');
  if (!i.matchingConsent) gaps.push('matching_consent_missing');
  // Soft requirement (SK-03): reported, but it does not block eligibility.
  const soft = i.experiences + i.qualifications === 0;
  if (soft) gaps.push('experience_or_qualification_missing');
  return {
    eligible: !gaps.includes('no_confirmed_skills') && !gaps.includes('matching_consent_missing'),
    gaps,
  };
}
