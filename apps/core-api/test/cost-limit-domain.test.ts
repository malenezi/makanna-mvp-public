import { describe, expect, it } from 'vitest';
import { RETRYABLE_CODES } from '../src/modules/candidates/domain/cv-processing';
import { COST_LIMIT_CODES, isCostLimit } from '../src/modules/matching';

describe('cost limit codes (privacy gap 6)', () => {
  it('recognises the gateway stop codes and nothing else', () => {
    expect(isCostLimit('COST_CAP_REACHED')).toBe(true);
    expect(isCostLimit('METER_UNAVAILABLE')).toBe(true);
    for (const c of ['MASKING_FAILED', 'INTERNAL_ERROR', '', null, undefined])
      expect(isCostLimit(c)).toBe(false);
  });
  it('a job stopped for cost is never retried automatically (fail closed)', () => {
    for (const c of COST_LIMIT_CODES) expect(RETRYABLE_CODES).not.toContain(c);
  });
});
