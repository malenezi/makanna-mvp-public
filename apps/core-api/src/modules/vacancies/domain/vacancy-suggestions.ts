/**
 * Vacancy extraction suggestions (T-05-06, AI-03, C3.5, C3.6). Pure rules, no framework.
 *
 * The AI service reads the vacancy's title and description (masked) and proposes skills with evidence
 * spans, whether the text marks each as required or preferred, and up to three occupations with a
 * confidence category and reason codes. Nothing here is a decision: the employer adds skills and picks
 * the occupation, and only confirmed skills are matched (BR-06). This file checks what the AI service
 * sends before anything is stored, with a closed vocabulary, and keeps provenance checkable.
 */
import { createHash } from 'node:crypto';

export const VACANCY_SUGGESTION_VERSION = 1;
export const SKILL_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const VACANCY_SUGGESTION_FLAGS = [
  'inferred',
  'ambiguous_term',
  'negated',
  'mixed_evidence',
  'low_confidence',
  'importance_unstated',
  'importance_conflict',
] as const;
export const VACANCY_SUGGESTION_LIMITATIONS = [
  'lexical_matching_only',
  'sample_taxonomy',
  'identifier_spans_excluded',
  'inferred_skills_need_review',
  'skills_truncated',
  'evidence_truncated',
  'no_occupation_signal',
] as const;
export const OCCUPATION_REASONS = [
  'title_names_occupation',
  'description_names_occupation',
  'core_skills_found',
  'core_skills_missing',
] as const;
const SECTIONS = ['required', 'preferred', 'responsibilities', 'skills', 'other'];
const CUES = ['required', 'preferred', 'not_required'];
const KINDS = ['label', 'alias', 'acronym', 'indicator'];
const CATEGORIES = ['high', 'medium', 'low'];
const VERSION_TEXT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
const MAX_SKILLS = 60;
const MAX_EVIDENCE = 5;
const MAX_OCCUPATIONS = 3;

export type Importance = 'required' | 'preferred';

export interface VacancyEvidence {
  mode: 'explicit' | 'inferred';
  kind: string;
  term: string;
  part: 'title' | 'description';
  start: number;
  end: number;
  section: string;
  cue: 'required' | 'preferred' | 'not_required' | null;
  context: string;
  flags: string[];
}

export interface VacancySkillSuggestion {
  skill: string;
  mode: 'explicit' | 'inferred';
  confidence: number;
  status: 'suggested' | 'needs_review';
  importance: Importance | null;
  importanceBasis: 'cue' | 'section' | 'none';
  flags: string[];
  evidence: VacancyEvidence[];
}

export interface OccupationReason {
  code: (typeof OCCUPATION_REASONS)[number];
  term?: string;
  kind?: string;
  skills?: string[];
  total?: number;
}

export interface OccupationSuggestion {
  occupation: string;
  family: string;
  score: number;
  category: 'high' | 'medium' | 'low';
  reasons: OccupationReason[];
}

export interface VacancySuggestions {
  vacancyVersion: number;
  maskingVersion: string;
  maskedEntities: Record<string, number>;
  extractor: string;
  lexicon: string;
  taxonomyVersion: string;
  thresholds: Record<string, number>;
  limitations: string[];
  skills: VacancySkillSuggestion[];
  occupations: OccupationSuggestion[];
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const ratio = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const hasControl = (s: string) => {
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c < 32 && c !== 10 && c !== 9) return true;
  }
  return false;
};
const text = (v: unknown, max: number) =>
  typeof v === 'string' && v.length > 0 && v.length <= max && !hasControl(v);

/** Problems with a suggestions body, empty when valid. Spans are checked against the text released. */
export function validateVacancySuggestions(
  value: unknown,
  lengths: { title: number; description: number },
): string[] {
  if (!isObj(value)) return ['suggestions must be an object'];
  const v = value;
  const out: string[] = [];
  if (!int(v.vacancyVersion, 1, 1_000_000)) out.push('vacancyVersion is invalid');
  for (const k of ['maskingVersion', 'extractor', 'lexicon', 'taxonomyVersion'])
    if (typeof v[k] !== 'string' || !VERSION_TEXT.test(v[k] as string)) out.push(`${k} is invalid`);
  if (
    !isObj(v.maskedEntities) ||
    Object.entries(v.maskedEntities).some(
      ([k, n]) => !/^[A-Z][A-Z_]{0,29}$/.test(k) || !int(n, 0, 100_000),
    )
  )
    out.push('maskedEntities is invalid');
  if (
    !isObj(v.thresholds) ||
    Object.keys(v.thresholds).length > 10 ||
    Object.entries(v.thresholds).some(([k, n]) => !/^[a-zA-Z]{1,30}$/.test(k) || !ratio(n))
  )
    out.push('thresholds is invalid');
  if (
    !Array.isArray(v.limitations) ||
    v.limitations.some(
      (l) => !(VACANCY_SUGGESTION_LIMITATIONS as readonly unknown[]).includes(l),
    ) ||
    new Set(v.limitations).size !== v.limitations.length
  )
    out.push('limitations is invalid');
  if (!Array.isArray(v.skills) || v.skills.length > MAX_SKILLS) out.push('skills is invalid');
  else {
    const seen = new Set<string>();
    v.skills.forEach((s, i) => {
      const p = skillProblems(s, lengths);
      out.push(...p.map((m) => `skills[${i}].${m}`));
      if (isObj(s) && typeof s.skill === 'string') {
        if (seen.has(s.skill)) out.push(`skills[${i}].skill is duplicated`);
        seen.add(s.skill);
      }
    });
  }
  if (!Array.isArray(v.occupations) || v.occupations.length > MAX_OCCUPATIONS)
    out.push('occupations is invalid');
  else {
    const seen = new Set<string>();
    v.occupations.forEach((o, i) => {
      out.push(...occupationProblems(o).map((m) => `occupations[${i}].${m}`));
      if (isObj(o) && typeof o.occupation === 'string') {
        if (seen.has(o.occupation)) out.push(`occupations[${i}].occupation is duplicated`);
        seen.add(o.occupation);
      }
    });
    const scores = v.occupations.map((o) => (isObj(o) ? o.score : null));
    if (scores.some((s, i) => i > 0 && (s as number) > (scores[i - 1] as number)))
      out.push('occupations must be ordered by score');
    if (v.occupations.length === 0 && Array.isArray(v.limitations))
      if (!v.limitations.includes('no_occupation_signal'))
        out.push('an empty occupation list needs the no_occupation_signal limitation');
  }
  return out;
}

function skillProblems(s: unknown, lengths: { title: number; description: number }): string[] {
  if (!isObj(s)) return ['must be an object'];
  const out: string[] = [];
  if (typeof s.skill !== 'string' || !SKILL_CODE.test(s.skill)) out.push('skill is invalid');
  if (s.mode !== 'explicit' && s.mode !== 'inferred') out.push('mode is invalid');
  if (!ratio(s.confidence)) out.push('confidence is invalid');
  if (s.status !== 'suggested' && s.status !== 'needs_review') out.push('status is invalid');
  if (s.importance !== 'required' && s.importance !== 'preferred' && s.importance !== null)
    out.push('importance is invalid');
  if (!['cue', 'section', 'none'].includes(s.importanceBasis as string))
    out.push('importanceBasis is invalid');
  const flags = Array.isArray(s.flags) ? s.flags : null;
  if (
    !flags ||
    flags.some((f) => !(VACANCY_SUGGESTION_FLAGS as readonly unknown[]).includes(f)) ||
    new Set(flags).size !== flags.length
  )
    out.push('flags is invalid');
  // Consistency: a plain suggestion has known importance and no reason for doubt (BR-02: the
  // employer still decides; this only keeps "suggested" honest).
  if (s.status === 'suggested' && (s.importance === null || s.mode !== 'explicit' || flags?.length))
    out.push('a suggested skill must be explicit, unflagged and of stated importance');
  if (s.importance === null && s.importanceBasis !== 'none')
    out.push('importanceBasis must be none when importance is empty');
  if (s.importance !== null && s.importanceBasis === 'none') out.push('importance needs a basis');
  if (s.mode === 'inferred' && flags && !flags.includes('inferred'))
    out.push('an inferred skill must carry the inferred flag');
  if (!Array.isArray(s.evidence) || s.evidence.length === 0 || s.evidence.length > MAX_EVIDENCE)
    out.push('evidence is invalid');
  else
    s.evidence.forEach((e, j) =>
      out.push(...evidenceProblems(e, lengths).map((m) => `evidence[${j}].${m}`)),
    );
  if (Array.isArray(s.evidence) && s.mode === 'explicit')
    if (!s.evidence.some((e) => isObj(e) && e.mode === 'explicit'))
      out.push('an explicit skill needs explicit evidence');
  return out;
}

function evidenceProblems(e: unknown, lengths: { title: number; description: number }): string[] {
  if (!isObj(e)) return ['must be an object'];
  const out: string[] = [];
  if (e.mode !== 'explicit' && e.mode !== 'inferred') out.push('mode is invalid');
  if (!KINDS.includes(e.kind as string)) out.push('kind is invalid');
  if ((e.kind === 'indicator') !== (e.mode === 'inferred')) out.push('kind does not match mode');
  if (!text(e.term, 120)) out.push('term is invalid');
  if (e.part !== 'title' && e.part !== 'description') out.push('part is invalid');
  else {
    const max = e.part === 'title' ? lengths.title : lengths.description;
    if (!int(e.start, 0, max) || !int(e.end, 1, max) || (e.end as number) <= (e.start as number))
      out.push('span is outside the text');
  }
  if (!SECTIONS.includes(e.section as string)) out.push('section is invalid');
  if (e.cue !== null && !CUES.includes(e.cue as string)) out.push('cue is invalid');
  if (!text(e.context, 400)) out.push('context is invalid');
  const flags = e.flags;
  if (
    !Array.isArray(flags) ||
    flags.some((f) => f !== 'ambiguous_term' && f !== 'negated') ||
    new Set(flags).size !== flags.length
  )
    out.push('flags is invalid');
  return out;
}

function occupationProblems(o: unknown): string[] {
  if (!isObj(o)) return ['must be an object'];
  const out: string[] = [];
  if (typeof o.occupation !== 'string' || !SKILL_CODE.test(o.occupation))
    out.push('occupation is invalid');
  if (typeof o.family !== 'string' || !SKILL_CODE.test(o.family)) out.push('family is invalid');
  if (!ratio(o.score)) out.push('score is invalid');
  if (!CATEGORIES.includes(o.category as string)) out.push('category is invalid');
  if (!Array.isArray(o.reasons) || o.reasons.length === 0 || o.reasons.length > 4)
    out.push('reasons is invalid');
  else
    o.reasons.forEach((r, i) => {
      if (!isObj(r) || !(OCCUPATION_REASONS as readonly unknown[]).includes(r.code))
        return void out.push(`reasons[${i}] is invalid`);
      const keys = Object.keys(r).filter((k) => k !== 'code');
      const named =
        r.code === 'title_names_occupation' || r.code === 'description_names_occupation';
      if (named) {
        if (!text(r.term, 120) || (r.kind !== 'label' && r.kind !== 'alias'))
          out.push(`reasons[${i}] is invalid`);
        if (keys.some((k) => k !== 'term' && k !== 'kind')) out.push(`reasons[${i}] is invalid`);
      } else {
        const skills = r.skills;
        if (
          !Array.isArray(skills) ||
          skills.length === 0 ||
          skills.length > 20 ||
          skills.some((x) => typeof x !== 'string' || !SKILL_CODE.test(x))
        )
          out.push(`reasons[${i}] is invalid`);
        if (r.code === 'core_skills_found' && !int(r.total, 1, 50))
          out.push(`reasons[${i}] is invalid`);
        if (keys.some((k) => k !== 'skills' && k !== 'total')) out.push(`reasons[${i}] is invalid`);
      }
    });
  return out;
}

/** Hash of the text the suggestions were read from: a change in either makes them outdated. */
export function sourceHash(title: string, description: string): string {
  return createHash('sha256').update(title).update('\u0000').update(description).digest('hex');
}

/**
 * Drops skills and occupations that are not in the published reference data and records how many.
 * Reason skill lists are filtered the same way, so an explanation never names an unknown code.
 */
export function cleanVacancySuggestions(
  s: VacancySuggestions,
  knownSkills: Set<string>,
  knownOccupations: Set<string>,
): { clean: VacancySuggestions; unknownSkills: number; unknownOccupations: number } {
  const skills = s.skills.filter((x) => knownSkills.has(x.skill));
  const occupations = s.occupations
    .filter((o) => knownOccupations.has(o.occupation))
    .map((o) => ({
      ...o,
      reasons: o.reasons
        .map((r) => (r.skills ? { ...r, skills: r.skills.filter((k) => knownSkills.has(k)) } : r))
        .filter((r) => !r.skills || r.skills.length > 0),
    }));
  const limitations = [...s.limitations];
  if (occupations.length === 0 && !limitations.includes('no_occupation_signal'))
    limitations.push('no_occupation_signal');
  return {
    clean: { ...s, skills, occupations, limitations },
    unknownSkills: s.skills.length - skills.length,
    unknownOccupations: s.occupations.length - occupations.length,
  };
}

/** Content-free summary for the job result check and the audit entry. */
export function vacancySuggestionCounts(s: VacancySuggestions) {
  return {
    skills: s.skills.length,
    suggested: s.skills.filter((x) => x.status === 'suggested').length,
    needsReview: s.skills.filter((x) => x.status === 'needs_review').length,
    required: s.skills.filter((x) => x.importance === 'required').length,
    preferred: s.skills.filter((x) => x.importance === 'preferred').length,
    importanceUnstated: s.skills.filter((x) => x.importance === null).length,
    occupations: s.occupations.length,
  };
}

/**
 * Provenance for a skill the employer saves as `extracted` (C3.5): it must be one of the current,
 * not outdated suggestions and not one the text says is not required. Returns the evidence text core
 * stores with the skill (the masked context of the first positive mention), or null when the skill
 * cannot be called extracted.
 */
export function extractedEvidence(s: VacancySuggestions | null, skill: string): string | null {
  const found = s?.skills.find((x) => x.skill === skill);
  if (!found || (found.flags.includes('negated') && !found.flags.includes('mixed_evidence')))
    return null;
  const ev = found.evidence.find((e) => !e.flags.includes('negated')) ?? found.evidence[0]!;
  return ev.context.slice(0, 500);
}
