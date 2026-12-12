/**
 * Skill suggestions extracted from a CV (T-05-05, C2.4, C2.5). Pure rules, no framework.
 *
 * The AI service links masked CV text to taxonomy skills and sends suggestions with evidence spans, a
 * rule-based confidence, the stated/inferred distinction, review flags and limitations. Nothing here is a
 * fact about the person: a suggestion becomes one of the seeker's skills only when the seeker accepts it,
 * and the skill list still needs the seeker's confirmation before matching (BR-06 for seekers, SK-05).
 * Everything is checked against a closed vocabulary and bounded sizes before it is stored, so a result
 * cannot smuggle free text other than the masked context snippets.
 */

export const SKILL_CODE = /^[a-z][a-z0-9_.-]{0,59}$/;
export const VERSION = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,59}$/;
export const SUGGESTION_FLAGS = [
  'inferred',
  'ambiguous_term',
  'negated',
  'aspirational',
  'mixed_evidence',
  'training_or_education_only',
  'low_confidence',
] as const;
export const SUGGESTION_LIMITATIONS = [
  'lexical_matching_only',
  'sample_taxonomy',
  'identifier_spans_excluded',
  'inferred_skills_need_review',
  'skills_truncated',
  'evidence_truncated',
  'ocr_not_available',
] as const;
const KINDS = ['label', 'alias', 'acronym', 'indicator'];
const SECTIONS = ['skills', 'experience', 'education', 'training', 'other'];
const SOURCE = /^(?:page:\d{1,4}|body|header|footer)$/;
export const MAX_SUGGESTIONS = 60;
export const MAX_EVIDENCE = 20;
export const MAX_CONTEXT = 400;

export type SuggestionDecision = 'pending' | 'accepted' | 'dismissed';

export interface SuggestionEvidence {
  mode: 'explicit' | 'inferred';
  kind: string;
  term: string;
  start: number;
  end: number;
  originalStart: number;
  originalEnd: number;
  source: string;
  section: string;
  context: string;
  flags: string[];
}

export interface SkillSuggestion {
  skill: string;
  mode: 'explicit' | 'inferred';
  confidence: number;
  status: 'suggested' | 'needs_review';
  flags: string[];
  evidence: SuggestionEvidence[];
}

export interface SkillSuggestions {
  extractor: string;
  lexicon: string;
  taxonomyVersion: string;
  thresholds: { reviewBelow: number; suggestMin: number };
  limitations: string[];
  skills: SkillSuggestion[];
}

/** What is stored: the suggestions plus the seeker's decisions, keyed by skill code. */
export interface StoredSuggestions extends SkillSuggestions {
  documentId: string;
  decisions: Record<string, { decision: Exclude<SuggestionDecision, 'pending'>; at: string }>;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const unit = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const int = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
/** Control characters other than tab and newline. */
const hasControl = (v: string) =>
  [...v].some((c) => {
    const n = c.charCodeAt(0);
    return (n < 0x20 && n !== 0x09 && n !== 0x0a) || n === 0x7f;
  });
const shortText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max && !hasControl(v);
const flagList = (v: unknown): v is string[] =>
  Array.isArray(v) &&
  v.length <= SUGGESTION_FLAGS.length &&
  v.every((f) => (SUGGESTION_FLAGS as readonly string[]).includes(f as string));

/**
 * Validates suggestions against the closed vocabulary and the stored text (spans must lie inside it).
 * Returns the problems, empty when valid. `textLength` is the normalized text's length; `originalLength`
 * the largest offset + 1 (spans in the extracted text).
 */
export function validateSuggestions(
  value: unknown,
  textLength: number,
  originalLength: number,
): string[] {
  if (!isObj(value)) return ['skills must be an object'];
  const out: string[] = [];
  if (!shortText(value.extractor, 60) || !VERSION.test(value.extractor as string))
    out.push('skills.extractor is invalid');
  if (!shortText(value.lexicon, 60) || !VERSION.test(value.lexicon as string))
    out.push('skills.lexicon is invalid');
  if (!shortText(value.taxonomyVersion, 60) || !VERSION.test(value.taxonomyVersion as string))
    out.push('skills.taxonomyVersion is invalid');
  const t = value.thresholds;
  if (!isObj(t) || !unit(t.reviewBelow) || !unit(t.suggestMin) || t.suggestMin > t.reviewBelow)
    out.push('skills.thresholds are invalid');
  if (
    !Array.isArray(value.limitations) ||
    !value.limitations.every((l) =>
      (SUGGESTION_LIMITATIONS as readonly string[]).includes(l as string),
    )
  )
    out.push('skills.limitations are invalid');
  if (!Array.isArray(value.skills) || value.skills.length > MAX_SUGGESTIONS) {
    out.push('skills.skills must be a list of at most 60');
    return out;
  }
  const seen = new Set<string>();
  value.skills.forEach((s: unknown, i) => {
    const at = `skills.skills[${i}]`;
    if (!isObj(s)) return out.push(`${at} must be an object`);
    if (typeof s.skill !== 'string' || !SKILL_CODE.test(s.skill))
      out.push(`${at}.skill is invalid`);
    else if (seen.has(s.skill)) out.push(`${at}.skill is repeated`);
    else seen.add(s.skill);
    if (s.mode !== 'explicit' && s.mode !== 'inferred') out.push(`${at}.mode is invalid`);
    if (!unit(s.confidence)) out.push(`${at}.confidence must be between 0 and 1`);
    if (s.status !== 'suggested' && s.status !== 'needs_review')
      out.push(`${at}.status is invalid`);
    if (!flagList(s.flags)) out.push(`${at}.flags are invalid`);
    // Safety net: an inferred or flagged skill is never offered as a plain suggestion.
    if (
      s.status === 'suggested' &&
      (s.mode !== 'explicit' || (Array.isArray(s.flags) && s.flags.length > 0))
    )
      out.push(`${at}.status must be needs_review for inferred or flagged skills`);
    if (!Array.isArray(s.evidence) || s.evidence.length < 1 || s.evidence.length > MAX_EVIDENCE)
      return out.push(`${at}.evidence must hold 1 to 20 items`);
    s.evidence.forEach((e: unknown, j) => {
      const ea = `${at}.evidence[${j}]`;
      if (!isObj(e)) return out.push(`${ea} must be an object`);
      if (e.mode !== 'explicit' && e.mode !== 'inferred') out.push(`${ea}.mode is invalid`);
      if (!KINDS.includes(e.kind as string)) out.push(`${ea}.kind is invalid`);
      if ((e.kind === 'indicator') !== (e.mode === 'inferred'))
        out.push(`${ea}.mode does not match kind`);
      if (!shortText(e.term, 120)) out.push(`${ea}.term is invalid`);
      if (!int(e.start) || !int(e.end) || e.start >= e.end || e.end > textLength)
        out.push(`${ea} span is outside the text`);
      if (
        !int(e.originalStart) ||
        !int(e.originalEnd) ||
        e.originalStart >= e.originalEnd ||
        e.originalEnd > originalLength
      )
        out.push(`${ea} original span is outside the extracted text`);
      if (typeof e.source !== 'string' || !SOURCE.test(e.source))
        out.push(`${ea}.source is invalid`);
      if (!SECTIONS.includes(e.section as string)) out.push(`${ea}.section is invalid`);
      if (!shortText(e.context, MAX_CONTEXT)) out.push(`${ea}.context is invalid`);
      if (!flagList(e.flags)) out.push(`${ea}.flags are invalid`);
    });
  });
  // Any explicit evidence makes the skill explicit; none makes it inferred.
  for (const [i, s] of (value.skills as Record<string, unknown>[]).entries()) {
    if (!isObj(s) || !Array.isArray(s.evidence)) continue;
    const anyExplicit = (s.evidence as Record<string, unknown>[]).some(
      (e) => e?.mode === 'explicit',
    );
    if (s.mode === 'inferred' && anyExplicit && !hasWeakOnlyExplicit(s))
      out.push(`skills.skills[${i}].mode must be explicit when explicit evidence supports it`);
    if (s.mode === 'explicit' && !anyExplicit)
      out.push(`skills.skills[${i}].mode must be inferred without explicit evidence`);
  }
  return out;
}

/** Explicit mentions that are all negated or aspirational do not make a skill explicit by themselves. */
function hasWeakOnlyExplicit(s: Record<string, unknown>): boolean {
  return (s.evidence as Record<string, unknown>[])
    .filter((e) => e.mode === 'explicit')
    .every(
      (e) => Array.isArray(e.flags) && e.flags.some((f) => f === 'negated' || f === 'aspirational'),
    );
}

/** Copies only the known fields (the validated object may carry extra keys). */
export function cleanSuggestions(v: SkillSuggestions): SkillSuggestions {
  return {
    extractor: v.extractor,
    lexicon: v.lexicon,
    taxonomyVersion: v.taxonomyVersion,
    thresholds: { reviewBelow: v.thresholds.reviewBelow, suggestMin: v.thresholds.suggestMin },
    limitations: [...v.limitations],
    skills: v.skills.map((s) => ({
      skill: s.skill,
      mode: s.mode,
      confidence: s.confidence,
      status: s.status,
      flags: [...s.flags],
      evidence: s.evidence.map((e) => ({
        mode: e.mode,
        kind: e.kind,
        term: e.term,
        start: e.start,
        end: e.end,
        originalStart: e.originalStart,
        originalEnd: e.originalEnd,
        source: e.source,
        section: e.section,
        context: e.context,
        flags: [...e.flags],
      })),
    })),
  };
}

/** Content-free counts for audit. */
export function suggestionCounts(v: SkillSuggestions) {
  return {
    skills: v.skills.length,
    suggested: v.skills.filter((s) => s.status === 'suggested').length,
    needsReview: v.skills.filter((s) => s.status === 'needs_review').length,
    inferred: v.skills.filter((s) => s.mode === 'inferred').length,
  };
}

/** The span reference kept with an accepted skill: where in which document, never the CV text itself. */
export function spanReference(documentId: string, e: SuggestionEvidence): string {
  return `cv:${documentId}#${e.start}-${e.end}`;
}
