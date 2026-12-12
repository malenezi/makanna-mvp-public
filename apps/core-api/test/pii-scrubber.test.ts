import { describe, expect, it } from 'vitest';
import { Writable } from 'node:stream';
import pino from 'pino';
import { REDACT_PATHS, scrub, scrubString } from '../src/common/pii-scrubber';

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
  it('never logs service signatures, authorization or CV processing bodies', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _enc, done) {
        lines.push(String(chunk));
        done();
      },
    });
    const log = pino({ redact: { paths: REDACT_PATHS, censor: '[redacted]' } }, sink);
    log.info({
      req: {
        headers: { 'x-makanna-signature': 't=1,v1=abc', authorization: 'Bearer x', host: 'core' },
      },
      body: { fingerprints: { key: 'k', items: [] }, content: 'JVBERi0' },
    });
    const out = lines.join('');
    expect(out).not.toContain('v1=abc');
    expect(out).not.toContain('Bearer x');
    expect(out).not.toContain('JVBERi0');
    expect(out).not.toContain('"key":"k"');
    expect(out).toContain('"host":"core"');
  });
});
