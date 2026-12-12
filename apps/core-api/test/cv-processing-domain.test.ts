import { describe, expect, it } from 'vitest';
import {
  interpretProcessing,
  fingerprint,
  normalizeIdentifier,
  nameParts,
  nameFingerprints,
  pick,
  RETRYABLE_CODES,
  shouldRetry,
  validateArtifacts,
} from '../src/modules/candidates/domain/cv-processing';

const prod = { requireProductionScan: true };
const dev = { requireProductionScan: false };
const provenance = { scanner: 'clamd', scanTrust: 'production', inputSha256: 'ab'.repeat(32) };

describe('CV processing outcome (T-06-02, C2.4)', () => {
  it('maps an extracted result to parsed, keeping only allowed facts', () => {
    const o = interpretProcessing(
      {
        status: 'succeeded',
        errorCode: null,
        result: {
          scan: 'clean',
          outcome: 'extracted',
          quality: { pages: 1, chars: 224, languages: ['ar'], text: 'سارة المثال' },
          provenance: { ...provenance, secret: 'x' },
          masking: { entities: { PERSON: 1, EMAIL: 1, 'bad key': 3, PHONE: -1 } },
          extraction: { extractor: 'lexical-v1', skills: 4, needsReview: 1, evidence: ['x'] },
        },
      },
      prod,
    );
    expect(o).toEqual({
      kind: 'parsed',
      quality: { pages: 1, chars: 224, languages: ['ar'] },
      provenance,
      maskedEntities: { PERSON: 1, EMAIL: 1 },
      extraction: { extractor: 'lexical-v1', skills: 4, needsReview: 1 },
    });
  });

  it('maps infected, scanned and refused documents', () => {
    expect(
      interpretProcessing(
        { status: 'succeeded', errorCode: null, result: { scan: 'infected', provenance } },
        prod,
      ).kind,
    ).toBe('infected');
    expect(
      interpretProcessing(
        {
          status: 'succeeded',
          errorCode: null,
          result: { scan: 'clean', outcome: 'unsupported_scanned', provenance },
        },
        prod,
      ),
    ).toMatchObject({ kind: 'unreadable', reason: 'scanned_unsupported' });
    expect(
      interpretProcessing(
        {
          status: 'succeeded',
          errorCode: null,
          result: { scan: 'clean', outcome: 'refused', code: 'ACTIVE_CONTENT', provenance },
        },
        prod,
      ),
    ).toMatchObject({ kind: 'unreadable', reason: 'active_content' });
  });

  it('never accepts a clean verdict from a development scanner in production (fail closed)', () => {
    const r = {
      status: 'succeeded' as const,
      errorCode: null,
      result: {
        scan: 'clean',
        outcome: 'extracted',
        provenance: { scanner: 'eicar-only-dev', scanTrust: 'development-only' },
      },
    };
    expect(interpretProcessing(r, prod)).toEqual({ kind: 'stop', code: 'SCAN_NOT_TRUSTED' });
    expect(interpretProcessing(r, dev).kind).toBe('parsed');
    // The real engine with test signatures only is not a security scan either.
    const testSigs = {
      ...r,
      result: { ...r.result, provenance: { scanner: 'clamd', scanTrust: 'test-signatures' } },
    };
    expect(interpretProcessing(testSigs, prod)).toEqual({ kind: 'stop', code: 'SCAN_NOT_TRUSTED' });
    const engine = { scannerEngine: 'ClamAV 1.5.5', signaturesVersion: '27500' };
    const official = {
      ...r,
      result: { ...r.result, provenance: { scanner: 'clamd', scanTrust: 'production', ...engine } },
    };
    expect(interpretProcessing(official, prod)).toMatchObject({
      kind: 'parsed',
      provenance: { scanTrust: 'production', ...engine },
    });
  });

  it('retries only failures that a later attempt can fix', () => {
    for (const code of RETRYABLE_CODES)
      expect(
        interpretProcessing({ status: 'failed', errorCode: code, result: null }, prod),
      ).toEqual({ kind: 'retry', code });
    expect(
      interpretProcessing(
        { status: 'failed', errorCode: 'PROCESSING_NOT_ALLOWED', result: null },
        prod,
      ),
    ).toEqual({ kind: 'stop', code: 'PROCESSING_NOT_ALLOWED' });
    expect(
      interpretProcessing({ status: 'failed', errorCode: 'not a code', result: null }, prod),
    ).toEqual({ kind: 'retry', code: 'INTERNAL_ERROR' });
  });

  it('refuses malformed results instead of guessing', () => {
    const bad = [
      null,
      'text',
      { scan: 'maybe' },
      { scan: 'clean', outcome: 'other', provenance },
      { scan: 'clean', outcome: 'refused', code: 'lower', provenance },
    ];
    for (const result of bad)
      expect(interpretProcessing({ status: 'succeeded', errorCode: null, result }, prod)).toEqual({
        kind: 'stop',
        code: 'INVALID_RESULT',
      });
  });

  it('keeps only short primitive values', () => {
    expect(
      pick(
        {
          a: 'x'.repeat(121),
          b: Number.NaN,
          c: true,
          d: ['ar', 'en'],
          e: { nested: 1 },
          f: Array(11).fill('x'),
          g: [1],
        },
        ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
      ),
    ).toEqual({ c: true, d: ['ar', 'en'] });
    expect(pick(null, ['a'])).toEqual({});
    expect(pick([1], ['0'])).toEqual({});
  });

  it('retries after the wait, up to the attempt limit, for retryable codes only', () => {
    const t0 = new Date('2026-12-11T10:00:00Z');
    const later = new Date('2026-12-11T10:05:00Z');
    expect(shouldRetry(1, 3, 'SCAN_UNAVAILABLE', t0, later, 300)).toBe(true);
    expect(shouldRetry(1, 3, 'SCAN_UNAVAILABLE', t0, t0, 300)).toBe(false);
    expect(shouldRetry(3, 3, 'SCAN_UNAVAILABLE', t0, later, 300)).toBe(false);
    expect(shouldRetry(1, 3, 'SCAN_NOT_TRUSTED', t0, later, 300)).toBe(false);
    expect(shouldRetry(1, 3, null, t0, later, 300)).toBe(false);
  });
});

describe('CV artifacts validation (T-06-02)', () => {
  const ok = {
    text: 'abc',
    offsets: [0, 1, 3],
    masked: '[PERSON_1]',
    maskingVersion: 'rules-v2',
    maskedEntities: { PERSON: 1 },
  };
  it('accepts well-formed artifacts', () => expect(validateArtifacts(ok)).toEqual([]));
  it('refuses malformed artifacts', () => {
    expect(validateArtifacts(null)).toEqual(['body must be an object']);
    expect(validateArtifacts({ ...ok, text: 1 })).toContain('text is invalid');
    expect(validateArtifacts({ ...ok, text: 'x'.repeat(200_001) })).toContain('text is invalid');
    expect(validateArtifacts({ ...ok, offsets: [0, 1] })).toContain(
      'offsets must be one non-decreasing index per character',
    );
    expect(validateArtifacts({ ...ok, offsets: [2, 1, 3] })).toContain(
      'offsets must be one non-decreasing index per character',
    );
    expect(validateArtifacts({ ...ok, offsets: 'x' })).toContain(
      'offsets must be one non-decreasing index per character',
    );
    expect(validateArtifacts({ ...ok, masked: null })).toContain('masked is invalid');
    expect(validateArtifacts({ ...ok, maskingVersion: 'Bad Version' })).toContain(
      'maskingVersion is invalid',
    );
    expect(validateArtifacts({ ...ok, maskedEntities: { PERSON: 'Sara' } })).toContain(
      'maskedEntities must map entity types to counts',
    );
    expect(validateArtifacts({ ...ok, maskedEntities: null })).toContain(
      'maskedEntities must map entity types to counts',
    );
  });
});

describe('identifier fingerprints (T-06-02, doc 04 §8)', () => {
  // Published synthetic test-vector key (not a credential); the same vector is in the Python tests.
  const VECTOR_KEY = Buffer.from('synthetic-test-secret-0123456789abcdef');
  it('matches the shared vector with the AI service', () => {
    expect(fingerprint(VECTOR_KEY, 'PERSON', '  سارة   المثال ')).toEqual({
      type: 'PERSON',
      words: 2,
      digest: '1dc02a4d95d3e6b6b2d492f2eeeaf84b28c3dad6b91472849810f26203b8615e',
    });
    expect(fingerprint(VECTOR_KEY, 'EMAIL', 'Sara.Synthetic@Example.TEST').digest).toBe(
      'edcbd67131da6ae179dd129292f8ff1cf53728fbd90a60f20580bb60be3cbee2',
    );
  });
  it('normalizes width, case and spacing; another key gives another digest', () => {
    expect(normalizeIdentifier(' ＳＡＲＡ  Example ')).toBe('sara example');
    expect(
      fingerprint(Buffer.from('another-key-0123456789'), 'PERSON', 'سارة المثال').digest,
    ).not.toBe('1dc02a4d95d3e6b6b2d492f2eeeaf84b28c3dad6b91472849810f26203b8615e');
  });
});

describe('name-part fingerprints (D-23)', () => {
  // Same published synthetic vector as the Python tests (tests/test_process_cv.py PART_VECTOR).
  const VECTOR_KEY = Buffer.from('synthetic-test-secret-0123456789abcdef');
  it('matches the shared vector with the AI service', () => {
    const name = '  سارة   بنت عبد الله المثال ';
    expect(nameParts(name)).toEqual(['سارة', 'الله', 'المثال']);
    const fps = nameFingerprints(VECTOR_KEY, name);
    expect(fps.map((f) => [f.words, f.digest.slice(0, 16)])).toEqual([
      [5, fingerprint(VECTOR_KEY, 'PERSON', name).digest.slice(0, 16)],
      [1, '74dec7673a297524'],
      [1, '09b108791e79bc78'],
      [1, '8ce39d1ab51c6a8f'],
    ]);
    expect(fps.every((f) => f.type === 'PERSON')).toBe(true);
  });
  it('skips particles, short words, duplicates and single-word names', () => {
    expect(nameParts('Omar bin Ali Al Example')).toEqual(['omar', 'ali', 'example']);
    expect(nameParts('Sara')).toEqual([]);
    expect(nameParts('Li Wu')).toEqual([]);
    expect(nameParts('Sara Sara Example')).toEqual(['sara', 'example']);
    expect(nameFingerprints(VECTOR_KEY, 'Sara')).toHaveLength(1);
  });
});
