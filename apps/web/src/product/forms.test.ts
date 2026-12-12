import { describe, expect, it } from 'vitest';
import { fieldsFromDetail } from './core-api';
import { optInt, outcomeUrl, readOutcome } from './forms';

describe('form outcomes', () => {
  it('maps validation details to field names', () => {
    expect(
      fieldsFromDetail('title is invalid; skills[2].code is invalid; city is invalid'),
    ).toEqual(['title', 'skills', 'city']);
    expect(fieldsFromDetail(undefined)).toEqual([]);
  });

  it('round-trips outcomes and drops anything unexpected', () => {
    const url = outcomeUrl(
      '/ar/x',
      { ok: false, code: 'VALIDATION_FAILED', fields: ['title'] },
      'saved',
    );
    const sp = Object.fromEntries(new URL(url, 'http://h').searchParams);
    expect(readOutcome(sp)).toEqual({
      error: 'VALIDATION_FAILED',
      fields: ['title'],
      ok: undefined,
    });
    expect(readOutcome({ error: '<script>', fields: 'a,<b>' })).toEqual({
      ok: undefined,
      error: undefined,
      fields: ['a'],
    });
  });

  it('reads Arabic-Indic digits', () => {
    const f = new FormData();
    f.set('n', '٣');
    f.set('bad', '2.5');
    expect(optInt(f, 'n')).toBe(3);
    expect(Number.isNaN(optInt(f, 'bad'))).toBe(true);
    expect(optInt(f, 'missing')).toBeNull();
  });
});
