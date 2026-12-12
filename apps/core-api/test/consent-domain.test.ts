import { describe, expect, it } from 'vitest';
import {
  type ConsentState,
  allows,
  nextAction,
  validateDecisions,
  validatePurposeText,
} from '../src/modules/privacy/domain/consent';

const g = (version = 1): ConsentState => ({ action: 'granted', version });
const d = (granted: boolean, version = 1) => ({ purpose: 'matching', version, granted });

describe('consent decisions (C7.1, BR-05)', () => {
  it('records only real changes', () => {
    expect(nextAction(null, d(true))).toBe('granted');
    expect(nextAction(null, d(false))).toBe('declined');
    expect(nextAction(g(), d(true))).toBeNull();
    expect(nextAction(g(), d(false))).toBe('withdrawn');
    expect(nextAction({ action: 'declined', version: 1 }, d(false))).toBeNull();
    expect(nextAction({ action: 'withdrawn', version: 1 }, d(false))).toBeNull();
    expect(nextAction({ action: 'declined', version: 1 }, d(true))).toBe('granted');
    expect(nextAction({ action: 'withdrawn', version: 1 }, d(true))).toBe('granted');
  });

  it('re-grants on a newer text version', () => {
    expect(nextAction(g(1), d(true, 2))).toBe('granted');
  });

  it('allows processing only under a standing grant', () => {
    expect(allows(null)).toBe(false);
    expect(allows(g())).toBe(true);
    expect(allows({ action: 'declined', version: 1 })).toBe(false);
    expect(allows({ action: 'withdrawn', version: 1 })).toBe(false);
  });

  it('validates decision lists', () => {
    expect(validateDecisions([d(true)])).toEqual([]);
    expect(validateDecisions([])).toEqual(['decisions must be a non-empty list']);
    expect(
      validateDecisions([{ purpose: 'Matching!', version: 0, granted: 'yes' }, d(true), d(false)]),
    ).toEqual([
      'decisions[0].purpose is invalid',
      'decisions[0].version is invalid',
      'decisions[0].granted must be true or false',
      'decisions[2].purpose is duplicated',
    ]);
  });

  it('requires bilingual texts and a reason for a new version', () => {
    expect(validatePurposeText({ titleAr: 'عنوان', provisional: true, reason: 'x' })).toEqual(
      expect.arrayContaining([
        'titleEn is required',
        'bodyAr is required',
        'reason of 3 to 500 characters is required',
      ]),
    );
  });
});
