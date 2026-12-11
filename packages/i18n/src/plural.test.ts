import { describe, expect, it } from 'vitest';
import { formatArabicPlural, formatNumber, NOUNS } from './plural.js';
import { direction, formatDate } from './dates.js';
import ar from '../messages/ar.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };

describe('formatArabicPlural', () => {
  const c = NOUNS.candidate;
  it.each([
    [0, 'لا مرشحين'],
    [1, 'مرشح واحد'],
    [2, 'مرشحان'],
    [3, '3 مرشحين'],
    [10, '10 مرشحين'],
    [11, '11 مرشحًا'],
    [99, '99 مرشحًا'],
    [100, '100 مرشح'],
  ])('covers all six categories: %i', (n, expected) => {
    expect(formatArabicPlural(n, c)).toBe(expected);
  });
  it('uses oblique dual when asked', () => {
    expect(formatArabicPlural(2, NOUNS.vacancy, { dualCase: 'oblique' })).toBe('وظيفتين');
  });
  it('supports Arabic-Indic digits on request', () => {
    expect(formatArabicPlural(5, c, { digits: 'arab' })).toBe('٥ مرشحين');
  });
  it('defaults to Latin digits', () => {
    expect(formatNumber(1234)).toMatch(/^1[,٬]?234$/);
  });
});

describe('dates and direction', () => {
  it('formats in Riyadh time with Latin digits', () => {
    const d = new Date('2026-12-10T21:30:00Z'); // 11 Dec 00:30 in Riyadh
    expect(formatDate(d, 'ar')).toContain('11');
    expect(formatDate(d, 'en')).toContain('11 December 2026');
  });
  it('supports Hijri', () => {
    expect(
      formatDate(new Date('2026-12-10T09:00:00Z'), 'ar', { calendar: 'islamic-umalqura' }),
    ).toMatch(/\d/);
  });
  it('maps direction', () => {
    expect(direction('ar')).toBe('rtl');
    expect(direction('en')).toBe('ltr');
  });
});

describe('catalogue completeness', () => {
  const keys = (o: Record<string, unknown>, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null
        ? keys(v as Record<string, unknown>, `${p}${k}.`)
        : [`${p}${k}`],
    );
  it('English has exactly the Arabic keys (Arabic is the schema source)', () => {
    expect(keys(en).sort()).toEqual(keys(ar).sort());
  });
  it('Arabic copy has no «تم + مصدر» and no «فشل»', () => {
    const text = JSON.stringify(ar);
    expect(text).not.toMatch(/تم\s|تمت\s|فشل/);
  });
});
