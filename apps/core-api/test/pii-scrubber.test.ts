import { describe, expect, it } from 'vitest';
import { scrub, scrubString } from '../src/common/pii-scrubber';

describe('PII scrubber (T-11-02)', () => {
  it.each([
    ['call 0500000123 now', 'call [phone] now'],
    ['+966500000123', '[phone]'],
    ['id 1000000001', 'id [national-id]'],
    ['mail sara@example.test', 'mail [email]'],
    ['iban SA0380000000608010167519', 'iban [iban]'],
  ])('masks %s', (input, expected) => {
    expect(scrubString(input)).toBe(expected);
  });
  it('walks nested objects and arrays', () => {
    expect(scrub({ a: { b: ['x 0500000123'] }, n: 3 })).toEqual({ a: { b: ['x [phone]'] }, n: 3 });
  });
  it('leaves ordinary text alone', () => {
    expect(scrubString('Vacancy V-2026-0042 approved')).toBe('Vacancy V-2026-0042 approved');
  });
});
