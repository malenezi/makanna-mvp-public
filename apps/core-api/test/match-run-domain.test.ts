import { describe, expect, it } from 'vitest';
import {
  COMPONENTS,
  MIN_REASONS,
  candidateRef,
  validateReasons,
  validateResults,
} from '../src/modules/match-runs';

const V = '33333333-3333-4333-8333-333333333333';
const U = '44444444-4444-4444-8444-444444444444';
const comps = Object.fromEntries(COMPONENTS.map((k) => [k, 0.5]));
const body = (refs: string[], over: Record<string, unknown> = {}) => ({
  scorer: 'composite-v1',
  configVersion: 'scoring-v0-provisional',
  inputHash: 'a'.repeat(64),
  results: refs.map((ref, i) => ({
    ref,
    rank: i + 1,
    composite: 0.9 - i * 0.1,
    components: comps,
    evidence: {},
    filters: {},
    belowThreshold: false,
  })),
  ...over,
});

describe('match run contract (T-05-08)', () => {
  it('refs are stable per vacancy and person, differ between vacancies, hide the id', () => {
    const r = candidateRef(V, U);
    expect(r).toBe(candidateRef(V, U));
    expect(r).not.toBe(candidateRef(U, V));
    expect(r).toMatch(/^[0-9a-f]{20}$/);
    expect(r).not.toContain(U.slice(0, 8));
  });

  it('accepts one result per released ref, in score order, for the run configuration', () => {
    expect(
      validateResults(body(['a', 'b']), new Set(['a', 'b']), 'scoring-v0-provisional'),
    ).toEqual([]);
  });

  it('refuses missing, extra or duplicate refs, wrong configuration, out-of-order ranks', () => {
    const released = new Set(['a', 'b']);
    const cfg = 'scoring-v0-provisional';
    expect(validateResults(body(['a']), released, cfg)).toContain(
      'results: one per released candidate',
    );
    expect(validateResults(body(['a', 'c']), released, cfg).join()).toMatch(/ref/);
    expect(validateResults(body(['a', 'a']), released, cfg).join()).toMatch(/ref/);
    expect(validateResults(body(['a', 'b'], { configVersion: 'x' }), released, cfg)).toContain(
      'configVersion: not this run',
    );
    const swapped = body(['a', 'b']);
    swapped.results[0]!.composite = 0.1;
    expect(validateResults(swapped, released, cfg).join()).toMatch(/score order/);
    const bad = body(['a', 'b']);
    bad.results[1]!.components = { ...comps, gender: 1 };
    expect(validateResults(bad, released, cfg).join()).toMatch(/components/);
    expect(validateResults(null, released, cfg)).toEqual(['body: object']);
  });
});

describe('validateReasons (T-05-09, AI-05)', () => {
  const ev = {
    held: new Set(['acc.gl', 'acc.ap']),
    required: new Set(['acc.gl', 'acc.recon']),
    preferred: new Set(['acc.erp']),
  };
  const text = { ar: 'نص', en: 'text' };
  const r = (code: string, params: Record<string, unknown> = {}) => ({
    code,
    params,
    text,
    phrasing: 'template',
  });
  const good = [
    r('REQUIRED_MATCHED', { matched: 1, total: 2, skills: ['acc.gl'], more: 0 }),
    r('REQUIRED_RELATED', { skill: 'acc.recon', via: 'acc.ap' }),
    r('PREFERRED_MATCHED', { matched: 0, total: 1 }),
    r('SIMILARITY', { band: 'low' }),
  ];

  it('accepts grounded reasons', () => {
    expect(validateReasons(good, ev)).toEqual([]);
  });

  it('refuses skills cited outside the evidence and unknown codes', () => {
    expect(
      validateReasons([r('REQUIRED_MATCHED', { skills: ['acc.recon'] }), ...good.slice(1)], ev),
    ).not.toEqual([]);
    expect(validateReasons([...good, r('REQUIRED_GAPS', { skills: ['acc.gl'] })], ev)).not.toEqual(
      [],
    );
    expect(validateReasons([...good, r('REQUIRED_NO_GAPS')], ev)).not.toEqual([]);
    expect(
      validateReasons([...good, r('PREFERRED_MATCHED', { skills: ['acc.gl'] })], ev),
    ).not.toEqual([]);
    expect(
      validateReasons([...good, r('REQUIRED_RELATED', { skill: 'acc.gl', via: 'acc.ap' })], ev),
    ).not.toEqual([]);
    expect(validateReasons([...good, r('SIMILARITY', { skills: ['acc.gl'] })], ev)).not.toEqual([]);
    expect(validateReasons([...good, r('BEST_CANDIDATE')], ev)).not.toEqual([]);
  });

  it('needs at least three reasons with text in both languages', () => {
    expect(validateReasons(good.slice(0, 2), ev)).toEqual(['reasons: at least 3']);
    expect(
      validateReasons([...good.slice(0, 3), { ...good[3], text: { ar: 'نص' } }], ev),
    ).not.toEqual([]);
    expect(
      validateReasons([...good.slice(0, 3), { ...good[3], phrasing: 'free' }], ev),
    ).not.toEqual([]);
    expect(MIN_REASONS).toBe(3);
  });

  it('refuses markup, links, line breaks and direction controls in reason text (LLM02)', () => {
    for (const bad of ['<b>x</b>', 'see https://x.test', 'a\nb', 'x\u202ey', '{{x}}'])
      expect(
        validateReasons([...good.slice(0, 3), { ...good[3], text: { ar: bad, en: 'ok' } }], ev),
      ).not.toEqual([]);
  });
});
