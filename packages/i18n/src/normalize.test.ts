import { describe, expect, it } from 'vitest';
import { matchesQuery, normalizeArabic } from './normalize.js';

describe('normalizeArabic', () => {
  it.each([
    ['إدارة', 'اداره'],
    ['إدارةُ المشاريعِ', 'اداره المشاريع'],
    ['مستشفى', 'مستشفي'],
    ['مـــحاسب', 'محاسب'],
    ['مسؤول', 'مسوول'],
    ['٣ سنوات', '3 سنوات'],
    ['  Data   Analyst ', 'data analyst'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeArabic(input)).toBe(expected);
  });
  it('matches across spellings', () => {
    expect(matchesQuery('إدارة المشاريع', 'اداره')).toBe(true);
    expect(matchesQuery('المحاسبة', 'مبيعات')).toBe(false);
    expect(matchesQuery('أي شيء', '')).toBe(true);
  });
});
