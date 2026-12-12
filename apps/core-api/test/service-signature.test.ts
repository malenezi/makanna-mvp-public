import { describe, expect, it } from 'vitest';
import { signRequest, verifyRequest } from '../src/common/security/service-signature';
import { acceptance, validateResult } from '../src/modules/matching/domain/ai-job';
import { modelVersionOf } from '../src/modules/matching/application/ai-jobs.service';

// Published synthetic test-vector key (not a credential); the same value is in the Python tests.
const VECTOR_KEY = 'synthetic-test-secret-0123456789abcdef';
const SECRET = VECTOR_KEY;
// Shared with apps/ai-service/tests/test_jobs.py: both sides must produce this value.
const VECTOR = 't=1765432100,v1=403744b2be420f2bad568cfadb730530fa904394e2d0fa783355d5d63f9e1367';
const BODY = '{"jobId":"x"}';
const PATH = '/v1/jobs/process_cv';
const NOW = 1765432100;

describe('service signature (T-05-01)', () => {
  it('matches the vector the AI service produces', () => {
    expect(signRequest(SECRET, 'POST', PATH, BODY, NOW)).toBe(VECTOR);
    expect(verifyRequest(SECRET, VECTOR, 'POST', PATH, BODY, NOW)).toBe(true);
  });

  it('refuses a changed body, path, method, stale time, wrong or empty secret, malformed header', () => {
    expect(verifyRequest(SECRET, VECTOR, 'POST', PATH, '{"jobId":"y"}', NOW)).toBe(false);
    expect(verifyRequest(SECRET, VECTOR, 'POST', '/v1/jobs/match_vacancy', BODY, NOW)).toBe(false);
    expect(verifyRequest(SECRET, VECTOR, 'PUT', PATH, BODY, NOW)).toBe(false);
    expect(verifyRequest(SECRET, VECTOR, 'POST', PATH, BODY, NOW + 301)).toBe(false);
    expect(verifyRequest(SECRET, VECTOR, 'POST', PATH, BODY, NOW - 301)).toBe(false);
    expect(verifyRequest('x'.repeat(40), VECTOR, 'POST', PATH, BODY, NOW)).toBe(false);
    expect(verifyRequest('', VECTOR, 'POST', PATH, BODY, NOW)).toBe(false);
    expect(verifyRequest(SECRET, undefined, 'POST', PATH, BODY, NOW)).toBe(false);
    expect(verifyRequest(SECRET, 't=abc,v1=00', 'POST', PATH, BODY, NOW)).toBe(false);
    expect(verifyRequest(SECRET, `t=${NOW},v1=${'z'.repeat(64)}`, 'POST', PATH, BODY, NOW)).toBe(
      false,
    );
  });
});

describe('AI job results (T-05-01)', () => {
  const id = '6f1c0f5e-1111-4a2b-9c3d-000000000001';
  const ok = {
    jobId: id,
    type: 'process_cv',
    status: 'succeeded',
    result: {},
    versions: { a: '1' },
  };

  it('accepts a well-formed result and names every problem otherwise', () => {
    expect(validateResult(id, ok)).toEqual([]);
    expect(
      validateResult(id, { ...ok, status: 'failed', result: undefined, errorCode: 'X1' }),
    ).toEqual([]);
    expect(validateResult(id, null)).toEqual(['body must be an object']);
    expect(validateResult(id, { ...ok, jobId: 'other' })).toContain('jobId must match the path');
    expect(validateResult(id, { ...ok, type: 'rank_people' })).toContain('type is invalid');
    expect(validateResult(id, { ...ok, result: undefined })).toContain(
      'a succeeded job needs a result object',
    );
    expect(validateResult(id, { ...ok, status: 'failed', errorCode: 'lower' })).toContain(
      'a failed job needs an errorCode',
    );
    expect(validateResult(id, { ...ok, versions: { 'Bad Key': '1' } })).toContain(
      'versions.Bad Key is invalid',
    );
    // Keys exactly as the AI service sends them (scanner trust, model call tags).
    const tags = {
      scanTrust: 'production',
      modelCalls: '1',
      'model.extraction': 'p/m@1;prompt=v1',
    };
    expect(validateResult(id, { ...ok, versions: tags })).toEqual([]);
    const many = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, '1']));
    expect(validateResult(id, { ...ok, versions: many })).toContain('versions has too many keys');
  });

  it('accepts once, acknowledges the same body again, refuses anything else', () => {
    expect(acceptance('dispatched', null, 'h1')).toBe('accept');
    expect(acceptance('succeeded', 'h1', 'h1')).toBe('repeat');
    expect(acceptance('failed', 'h1', 'h1')).toBe('repeat');
    expect(acceptance('succeeded', 'h1', 'h2')).toBe('conflict');
    expect(acceptance('queued', null, 'h1')).toBe('conflict');
    expect(acceptance('cancelled', null, 'h1')).toBe('conflict');
  });

  it('writes versions in a stable order for the audit column', () => {
    expect(modelVersionOf({ extractor: 'x1', embedding: 'e1' })).toBe('embedding=e1;extractor=x1');
  });
});
