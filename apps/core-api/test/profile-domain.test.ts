import { describe, expect, it } from 'vitest';
import {
  profileGaps,
  validateExperience,
  validateProfilePatch,
  validateQualification,
  validateSkillCodes,
} from '../src/modules/candidates/domain/profile';

const S = {
  contractTypes: ['full_time', 'part_time'],
  qualificationLevels: ['secondary', 'bachelor'],
  languageLevels: ['basic', 'fluent', 'native'],
};

describe('seeker profile (C2.1, SK-03)', () => {
  it('accepts contact and preferences, and refuses protected attributes', () => {
    expect(
      validateProfilePatch(
        {
          fullName: 'سارة التجريبية',
          email: 'sara@example.test',
          city: 'الرياض',
          preferredCities: ['الرياض', 'جدة'],
          preferredContractTypes: ['full_time'],
          languages: [{ code: 'ar', level: 'native' }],
        },
        S,
      ),
    ).toEqual([]);
    expect(
      validateProfilePatch(
        { gender: 'f', birthDate: '1990-01-01', nationality: 'x', maritalStatus: 'y' },
        S,
      ),
    ).toEqual([
      'gender is not editable',
      'birthDate is not editable',
      'nationality is not editable',
      'maritalStatus is not editable',
    ]);
    expect(validateProfilePatch({ email: 'nope', preferredContractTypes: ['gig'] }, S)).toEqual([
      'email is invalid',
      'preferredContractTypes is invalid',
    ]);
  });

  it('checks experience dates', () => {
    expect(validateExperience({ title: 'محاسب', start: '2020-01', end: '2022-06' })).toEqual([]);
    expect(validateExperience({ title: 'محاسب', start: '2020-01', current: true })).toEqual([]);
    expect(
      validateExperience({ title: '', start: '2020-13', end: '2019-01', current: true }),
    ).toEqual([
      'title is required',
      'start must be YYYY-MM',
      'a current position has no end',
      'end must not be before start',
    ]);
  });

  it('checks qualifications against the configured levels', () => {
    expect(validateQualification({ level: 'bachelor', year: 2015 }, S)).toEqual([]);
    expect(validateQualification({ level: 'phd', year: 1800 }, S)).toEqual([
      'level is invalid',
      'year is invalid',
    ]);
  });

  it('validates skill codes', () => {
    expect(validateSkillCodes(['acc.gl', 'acc.ap'])).toEqual([]);
    expect(validateSkillCodes(['acc.gl', 'acc.gl', ''])).toEqual([
      'skills[1] is duplicated',
      'skills[2] is invalid',
    ]);
  });

  it('is match-eligible with confirmed skills and the matching consent; experience is a soft gap', () => {
    const base = {
      skills: 2,
      skillsConfirmed: true,
      matchingConsent: true,
      experiences: 0,
      qualifications: 0,
    };
    expect(profileGaps(base)).toEqual({
      eligible: true,
      gaps: ['experience_or_qualification_missing'],
    });
    expect(profileGaps({ ...base, matchingConsent: false }).eligible).toBe(false);
    expect(profileGaps({ ...base, skillsConfirmed: false }).gaps).toContain('no_confirmed_skills');
    expect(profileGaps({ ...base, experiences: 1 })).toEqual({ eligible: true, gaps: [] });
  });
});
