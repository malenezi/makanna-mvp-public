import { describe, expect, it } from 'vitest';
import {
  VACANCY_STATUSES,
  VACANCY_TRANSITIONS,
  type VacancyAction,
  type VacancySettings,
  deriveLevel,
  findVacancyTransition,
  missingForPublication,
  readinessGaps,
  validateSkills,
  validateVacancyPatch,
} from '../src/modules/vacancies/domain/vacancy';

const S: VacancySettings = {
  contractTypes: ['full_time', 'part_time', 'temporary'],
  qualificationLevels: ['none', 'secondary', 'bachelor'],
  languageLevels: ['basic', 'good', 'fluent', 'native'],
  descriptionMinLength: 80,
  levelBands: [
    { code: 'senior', minYears: 7 },
    { code: 'entry', minYears: 0 },
    { code: 'mid', minYears: 3 },
  ],
  hrScope: 'assigned',
};

const ACTIONS: VacancyAction[] = ['publish', 'pause', 'resume', 'close'];
const EXPECTED: Record<string, string | undefined> = {
  'draft:publish': 'published',
  'published:pause': 'paused',
  'paused:resume': 'published',
  'published:close': 'closed',
  'paused:close': 'closed',
};

describe('vacancy lifecycle (C3.3, 100 % of pairs)', () => {
  for (const from of VACANCY_STATUSES)
    for (const action of ACTIONS)
      it(`${from} --${action}--> ${EXPECTED[`${from}:${action}`] ?? 'refused'}`, () => {
        expect(findVacancyTransition(from, action)?.to).toBe(EXPECTED[`${from}:${action}`]);
      });

  it('guards every move into published and asks a reason only for closing', () => {
    for (const t of VACANCY_TRANSITIONS) {
      expect(t.guarded).toBe(t.to === 'published');
      expect(t.reasonRequired).toBe(t.action === 'close');
    }
  });

  it('never leaves closed', () => {
    expect(VACANCY_TRANSITIONS.filter((t) => t.from === 'closed')).toEqual([]);
  });
});

describe('vacancy fields (C3.4, EM-05)', () => {
  it('accepts a complete, valid patch', () => {
    expect(
      validateVacancyPatch(
        {
          title: 'محاسب',
          description: 'وصف',
          city: 'الرياض',
          contractType: 'full_time',
          experienceMin: 2,
          experienceMax: 5,
          qualificationLevel: 'bachelor',
          qualificationField: 'المحاسبة',
          languages: [
            { code: 'ar', level: 'native' },
            { code: 'en', level: 'good' },
          ],
        },
        S,
      ),
    ).toEqual([]);
  });

  it('reports invalid values, unknown fields and an inverted experience range', () => {
    expect(
      validateVacancyPatch(
        {
          title: '',
          contractType: 'freelance',
          experienceMin: 6,
          experienceMax: 2,
          languages: [
            { code: 'ar', level: 'native' },
            { code: 'ar', level: 'good' },
          ],
          status: 'published',
          sector: 'retail',
        },
        S,
      ).sort(),
    ).toEqual(
      [
        'contractType is invalid',
        'experienceMin must not exceed experienceMax',
        'languages is invalid',
        'sector is not editable',
        'status is not editable',
        'title is invalid',
      ].sort(),
    );
    expect(validateVacancyPatch({ experienceMin: 51 }, S)).toEqual(['experienceMin is invalid']);
    expect(validateVacancyPatch({ languages: [{ code: 'arabic', level: 'good' }] }, S)).toEqual([
      'languages is invalid',
    ]);
  });

  it('lists the fields required before publishing', () => {
    expect(
      missingForPublication(
        {
          title: 'محاسب',
          description: 'قصير',
          city: null,
          contractType: 'full_time',
          experienceMin: null,
          experienceMax: null,
          qualificationLevel: null,
          qualificationField: null,
          languages: [],
        },
        S,
      ),
    ).toEqual(['description', 'city', 'experienceMin']);
  });

  it('derives the level from the minimum experience using the configured bands', () => {
    expect(deriveLevel(null, S)).toBeNull();
    expect(deriveLevel(0, S)).toBe('entry');
    expect(deriveLevel(3, S)).toBe('mid');
    expect(deriveLevel(6, S)).toBe('mid');
    expect(deriveLevel(12, S)).toBe('senior');
  });
});

describe('vacancy skills and readiness (C3.5)', () => {
  it('validates the skills list', () => {
    expect(
      validateSkills([{ code: 'acc.gl', importance: 'required', source: 'added', evidence: null }]),
    ).toEqual([]);
    expect(
      validateSkills([
        { code: 'acc.gl', importance: 'must', source: 'added' },
        { code: 'acc.gl', importance: 'required', source: 'guessed' },
      ]),
    ).toEqual([
      'skills[0].importance is invalid',
      'skills[1].code is duplicated',
      'skills[1].source is invalid',
    ]);
    expect(validateSkills('acc.gl')).toEqual(['skills must be a list']);
    expect(validateSkills(Array.from({ length: 41 }, (_, i) => ({ code: `s${i}` })))).toEqual([
      'at most 40 skills',
    ]);
  });

  it('is ready for matching only when published, confirmed and complete', () => {
    const ready = {
      establishmentActive: true,
      fieldsMissing: [],
      occupationCode: 'acc.accountant',
      requiredSkills: 2,
      confirmed: true,
      status: 'published' as const,
    };
    expect(readinessGaps(ready)).toEqual([]);
    expect(
      readinessGaps({
        establishmentActive: false,
        fieldsMissing: ['city'],
        occupationCode: null,
        requiredSkills: 0,
        confirmed: false,
        status: 'draft',
      }),
    ).toEqual([
      'establishment_not_active',
      'fields_incomplete',
      'occupation_missing',
      'required_skill_missing',
      'not_confirmed',
      'not_published',
    ]);
    expect(readinessGaps({ ...ready, status: 'paused' })).toEqual(['not_published']);
  });
});
