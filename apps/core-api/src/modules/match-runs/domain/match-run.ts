import { createHash } from 'node:crypto';

/** T-05-08 (A05): the contract between core and the matcher. Pure rules, no framework. */

export const MATCH_INPUT_FORMAT = 'match-input-v1';
export const COMPONENTS = [
  'requiredCoverage',
  'preferredCoverage',
  'semanticSimilarity',
  'experienceRelevance',
  'qualificationsLanguages',
] as const;
export const FILTERS = ['location', 'experience', 'qualification'] as const;
export type FilterName = (typeof FILTERS)[number];
export type FilterMode = 'flag' | 'exclude';

/**
 * Pseudonymous reference of a seeker for one vacancy: stable across reruns (so the same input gives
 * the same ranking), different between vacancies, and not reversible without core's ids.
 */
export function candidateRef(vacancyId: string, userId: string): string {
  return createHash('sha256').update(`match:${vacancyId}:${userId}`).digest('hex').slice(0, 20);
}

export interface ScoredResult {
  ref: string;
  rank: number;
  composite: number;
  components: Record<string, number | null>;
  evidence: Record<string, unknown>;
  reasons?: unknown;
  filters: Record<string, unknown>;
  belowThreshold: boolean;
}

const inUnit = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1;

/**
 * Problems with the matcher's results (empty when valid): exactly one result per released ref,
 * ranks 1..n in score order, every component named and in [0, 1] or null, the configuration version
 * of the run. Values are never echoed.
 */
export function validateResults(
  body: unknown,
  released: ReadonlySet<string>,
  configVersion: string,
): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ['body: object'];
  const b = body as Record<string, unknown>;
  const problems: string[] = [];
  if (b.configVersion !== configVersion) problems.push('configVersion: not this run');
  if (typeof b.scorer !== 'string' || !/^[a-z0-9.-]{1,40}$/.test(b.scorer)) problems.push('scorer');
  if (typeof b.inputHash !== 'string' || !/^[0-9a-f]{64}$/.test(b.inputHash))
    problems.push('inputHash');
  const results = b.results;
  if (!Array.isArray(results)) return [...problems, 'results: list'];
  if (results.length !== released.size) problems.push('results: one per released candidate');
  const seen = new Set<string>();
  const ranks: number[] = [];
  let previous = Number.POSITIVE_INFINITY;
  const sorted = [...results].sort(
    (x, y) => ((x as ScoredResult).rank ?? 0) - ((y as ScoredResult).rank ?? 0),
  );
  for (const [i, raw] of sorted.entries()) {
    const r = raw as Partial<ScoredResult>;
    if (typeof r.ref !== 'string' || !released.has(r.ref) || seen.has(r.ref)) {
      problems.push(`results[${i}].ref`);
      continue;
    }
    seen.add(r.ref);
    if (!Number.isInteger(r.rank)) problems.push(`results[${i}].rank`);
    else ranks.push(r.rank!);
    if (!inUnit(r.composite)) problems.push(`results[${i}].composite`);
    else if (r.composite! > previous + 1e-9)
      problems.push(`results[${i}].rank: out of score order`);
    else previous = r.composite!;
    const c = r.components;
    if (
      typeof c !== 'object' ||
      c === null ||
      Object.keys(c).sort().join() !== [...COMPONENTS].sort().join() ||
      !Object.values(c).every((v) => v === null || inUnit(v))
    )
      problems.push(`results[${i}].components`);
    if (typeof r.evidence !== 'object' || r.evidence === null)
      problems.push(`results[${i}].evidence`);
    if (typeof r.belowThreshold !== 'boolean') problems.push(`results[${i}].belowThreshold`);
  }
  if (ranks.length === results.length && ranks.some((r, i) => r !== i + 1))
    problems.push('results: ranks must be 1..n');
  return problems.slice(0, 20);
}

/** SHA-256 of the exact JSON core released. */
export function releaseHash(json: string): string {
  return createHash('sha256').update(json).digest('hex');
}

/** T-05-09 (A06): reason codes the AI service may send, from template version `reasons-v1`. */
export const REASON_CODES = [
  'REQUIRED_MATCHED',
  'REQUIRED_GAPS',
  'REQUIRED_NO_GAPS',
  'REQUIRED_RELATED',
  'PREFERRED_MATCHED',
  'EXPERIENCE_MET',
  'EXPERIENCE_BELOW',
  'QUALIFICATION_MET',
  'QUALIFICATION_BELOW',
  'LANGUAGES_MET',
  'LANGUAGES_BELOW',
  'LOCATION_MET',
  'LOCATION_FLAG',
  'SIMILARITY',
] as const;
export const MIN_REASONS = 3;
const MAX_REASONS = 16;
const MAX_TEXT = 400;
const CODES = new Set<string>(REASON_CODES);
// Reason text is shown to people: no markup, links, line breaks or direction controls (LLM02).
const UNSAFE_TEXT = /[<>{}\n\r\u200b-\u200f\u202a-\u202e\u2066-\u2069]|https?:|www\./i;

export interface ReasonEvidence {
  /** Confirmed skills released for this candidate. */
  held: ReadonlySet<string>;
  required: ReadonlySet<string>;
  preferred: ReadonlySet<string>;
}

const strings = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length <= 16 && v.every((x) => typeof x === 'string')
    ? (v as string[])
    : null;

/**
 * Core's own grounding check (AI-05), independent of the AI service's: at least three reasons, known
 * codes, text in both languages, and every cited skill where the code says it is: held skills in the
 * released profile, gaps among the vacancy's required skills and not held. Values are never echoed.
 */
export function validateReasons(reasons: unknown, ev: ReasonEvidence): string[] {
  if (!Array.isArray(reasons) || reasons.length < MIN_REASONS || reasons.length > MAX_REASONS)
    return ['reasons: at least 3'];
  const problems: string[] = [];
  for (const [i, raw] of reasons.entries()) {
    const r = raw as { code?: unknown; params?: unknown; text?: unknown; phrasing?: unknown };
    if (typeof r?.code !== 'string' || !CODES.has(r.code)) {
      problems.push(`reasons[${i}].code`);
      continue;
    }
    const t = r.text as Record<string, unknown> | null;
    if (
      typeof t !== 'object' ||
      t === null ||
      Object.keys(t).sort().join() !== 'ar,en' ||
      !Object.values(t).every(
        (x) => typeof x === 'string' && x.trim() && x.length <= MAX_TEXT && !UNSAFE_TEXT.test(x),
      )
    )
      problems.push(`reasons[${i}].text`);
    if (r.phrasing !== 'template' && r.phrasing !== 'model')
      problems.push(`reasons[${i}].phrasing`);
    const p = (typeof r.params === 'object' && r.params !== null ? r.params : {}) as Record<
      string,
      unknown
    >;
    const skills = 'skills' in p ? strings(p.skills) : [];
    if (skills === null) {
      problems.push(`reasons[${i}].params`);
      continue;
    }
    const ok = (() => {
      switch (r.code) {
        case 'REQUIRED_MATCHED':
          return skills.every((s) => ev.held.has(s) && ev.required.has(s));
        case 'PREFERRED_MATCHED':
          return skills.every((s) => ev.held.has(s) && ev.preferred.has(s));
        case 'REQUIRED_GAPS':
          return skills.length > 0 && skills.every((s) => ev.required.has(s) && !ev.held.has(s));
        case 'REQUIRED_NO_GAPS':
          return [...ev.required].every((s) => ev.held.has(s));
        case 'REQUIRED_RELATED':
          return (
            typeof p.skill === 'string' &&
            typeof p.via === 'string' &&
            ev.required.has(p.skill) &&
            !ev.held.has(p.skill) &&
            ev.held.has(p.via)
          );
        default:
          return !('skills' in p) && !('skill' in p) && !('via' in p);
      }
    })();
    if (!ok) problems.push(`reasons[${i}]: cites a skill not in the evidence`);
  }
  return problems.slice(0, 20);
}
