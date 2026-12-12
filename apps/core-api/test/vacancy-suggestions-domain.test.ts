import { describe, expect, it } from 'vitest';
import {
  type VacancySuggestions,
  cleanVacancySuggestions,
  extractedEvidence,
  sourceHash,
  vacancySuggestionCounts,
  validateVacancySuggestions,
} from '../src/modules/vacancies/domain/vacancy-suggestions';

const LENGTHS = { title: 20, description: 200 };
const ev = (over: Record<string, unknown> = {}) => ({
  mode: 'explicit',
  kind: 'label',
  term: 'Payroll',
  part: 'description',
  start: 10,
  end: 17,
  section: 'required',
  cue: null,
  context: '… Payroll …',
  flags: [],
  ...over,
});
const skill = (over: Record<string, unknown> = {}) => ({
  skill: 'hr.payroll',
  mode: 'explicit',
  confidence: 0.9,
  status: 'suggested',
  importance: 'required',
  importanceBasis: 'section',
  flags: [],
  evidence: [ev()],
  ...over,
});
const body = (over: Record<string, unknown> = {}) => ({
  vacancyVersion: 3,
  maskingVersion: 'rules-v2',
  maskedEntities: { EMAIL: 1 },
  extractor: 'vacancy-lexical-v1',
  lexicon: 'lexicon-dev-sample-v0.2',
  taxonomyVersion: 'dev-sample-v0',
  thresholds: { reviewBelow: 0.75 },
  limitations: ['lexical_matching_only'],
  skills: [skill()],
  occupations: [
    {
      occupation: 'hr.payroll_officer',
      family: 'hr',
      score: 0.9,
      category: 'high',
      reasons: [{ code: 'title_names_occupation', term: 'Payroll officer', kind: 'label' }],
    },
  ],
  ...over,
});

describe('vacancy suggestions (T-05-06)', () => {
  it('accepts a well-formed body', () => {
    expect(validateVacancySuggestions(body(), LENGTHS)).toEqual([]);
  });

  it('keeps "suggested" honest: stated importance, explicit, unflagged', () => {
    const cases = [
      skill({ importance: null, importanceBasis: 'none' }),
      skill({
        mode: 'inferred',
        flags: ['inferred'],
        evidence: [ev({ mode: 'inferred', kind: 'indicator' })],
      }),
      skill({ flags: ['ambiguous_term'] }),
    ];
    for (const s of cases)
      expect(validateVacancySuggestions(body({ skills: [s] }), LENGTHS).join()).toMatch(
        /suggested skill must be explicit/,
      );
    expect(
      validateVacancySuggestions(
        body({
          skills: [
            skill({
              status: 'needs_review',
              importance: null,
              importanceBasis: 'section',
              flags: ['importance_unstated'],
            }),
          ],
        }),
        LENGTHS,
      ).join(),
    ).toMatch(/importanceBasis must be none/);
  });

  it('refuses spans outside the released text and an unknown vocabulary', () => {
    const out = (s: unknown) => validateVacancySuggestions(body({ skills: [s] }), LENGTHS).join();
    expect(out(skill({ evidence: [ev({ end: 201 })] }))).toMatch(/outside the text/);
    expect(out(skill({ evidence: [ev({ part: 'title', start: 15, end: 25 })] }))).toMatch(
      /outside/,
    );
    expect(out(skill({ evidence: [ev({ start: 5, end: 5 })] }))).toMatch(/outside/);
    expect(out(skill({ flags: ['hired'], status: 'needs_review' }))).toMatch(/flags is invalid/);
    expect(out(skill({ evidence: [ev({ cue: 'must' })] }))).toMatch(/cue is invalid/);
    expect(out(skill({ evidence: [ev({ kind: 'indicator' })] }))).toMatch(/kind does not match/);
    expect(out(skill({ evidence: [ev({ context: 'a\u0000b' })] }))).toMatch(/context/);
    expect(
      validateVacancySuggestions(body({ limitations: ['decided_for_you'] }), LENGTHS).join(),
    ).toMatch(/limitations/);
  });

  it('checks occupations: at most three, ordered, with known reason codes', () => {
    const occ = (
      code: string,
      score: number,
      reasons: unknown[] = [{ code: 'core_skills_found', skills: ['hr.payroll'], total: 3 }],
    ) => ({
      occupation: code,
      family: 'hr',
      score,
      category: 'low',
      reasons,
    });
    const v = (occupations: unknown[], limitations = ['lexical_matching_only']) =>
      validateVacancySuggestions(body({ occupations, limitations }), LENGTHS).join();
    expect(v([occ('a', 0.2), occ('b', 0.5)])).toMatch(/ordered by score/);
    expect(v([occ('a', 0.5), occ('b', 0.4), occ('c', 0.3), occ('d', 0.2)])).toMatch(
      /occupations is invalid/,
    );
    expect(v([occ('a', 0.5, [{ code: 'gut_feeling' }])])).toMatch(/reasons\[0\] is invalid/);
    expect(v([])).toMatch(/no_occupation_signal/);
    expect(v([], ['no_occupation_signal'])).toBe('');
  });

  it('drops unknown codes and keeps reasons naming known skills only', () => {
    const s = body({
      skills: [skill(), skill({ skill: 'zz.x' })],
      occupations: [
        {
          occupation: 'hr.payroll_officer',
          family: 'hr',
          score: 0.5,
          category: 'medium',
          reasons: [{ code: 'core_skills_found', skills: ['zz.x', 'hr.payroll'], total: 3 }],
        },
        {
          occupation: 'zz.o',
          family: 'zz',
          score: 0.2,
          category: 'low',
          reasons: [{ code: 'core_skills_missing', skills: ['zz.x'] }],
        },
      ],
    }) as unknown as VacancySuggestions;
    const { clean, unknownSkills, unknownOccupations } = cleanVacancySuggestions(
      s,
      new Set(['hr.payroll']),
      new Set(['hr.payroll_officer']),
    );
    expect(unknownSkills).toBe(1);
    expect(unknownOccupations).toBe(1);
    expect(clean.occupations[0]!.reasons[0]!.skills).toEqual(['hr.payroll']);
    const none = cleanVacancySuggestions(s, new Set(), new Set());
    expect(none.clean.limitations).toContain('no_occupation_signal');
    expect(vacancySuggestionCounts(clean)).toMatchObject({
      skills: 1,
      required: 1,
      occupations: 1,
    });
  });

  it('gives provenance evidence only for current, not negated suggestions', () => {
    const s = body({
      skills: [
        skill(),
        skill({
          skill: 'acc.vat',
          status: 'needs_review',
          importance: null,
          importanceBasis: 'none',
          flags: ['negated'],
          evidence: [ev({ flags: ['negated'] })],
        }),
      ],
    }) as unknown as VacancySuggestions;
    expect(extractedEvidence(s, 'hr.payroll')).toBe('… Payroll …');
    expect(extractedEvidence(s, 'acc.vat')).toBeNull();
    expect(extractedEvidence(s, 'it.network')).toBeNull();
    expect(extractedEvidence(null, 'hr.payroll')).toBeNull();
  });

  it('hashes title and description so a change in either is detected', () => {
    expect(sourceHash('a', 'bc')).not.toBe(sourceHash('ab', 'c'));
    expect(sourceHash('a', 'b')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('vacancy suggestions: masked entity counts as the AI service reports them', () => {
  it('accepts upper-case entity types and refuses anything else', () => {
    expect(
      validateVacancySuggestions(body({ maskedEntities: { PERSON: 1, EMAIL: 2 } }), LENGTHS),
    ).toEqual([]);
    expect(
      validateVacancySuggestions(body({ maskedEntities: { 'a b': 1 } }), LENGTHS).join(),
    ).toMatch(/maskedEntities/);
  });
});
