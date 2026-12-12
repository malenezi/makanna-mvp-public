import { describe, expect, it } from 'vitest';
import { validateArtifacts } from '../src/modules/candidates/domain/cv-processing';
import {
  cleanSuggestions,
  spanReference,
  suggestionCounts,
  validateSuggestions,
  type SkillSuggestions,
} from '../src/modules/candidates/domain/skill-suggestions';

const text = 'Skills: payroll, balance sheet';
const evidence = (over: Record<string, unknown> = {}) => ({
  mode: 'explicit',
  kind: 'label',
  term: 'Payroll',
  start: 8,
  end: 15,
  originalStart: 8,
  originalEnd: 15,
  source: 'page:1',
  section: 'skills',
  context: 'Skills: payroll, balance sheet',
  flags: [],
  ...over,
});
const valid = (): SkillSuggestions =>
  ({
    extractor: 'lexical-v1',
    lexicon: 'lexicon-dev-sample-v0.1',
    taxonomyVersion: 'dev-sample-v0',
    thresholds: { reviewBelow: 0.75, suggestMin: 0.5 },
    limitations: ['lexical_matching_only', 'sample_taxonomy'],
    skills: [
      {
        skill: 'hr.payroll',
        mode: 'explicit',
        confidence: 0.93,
        status: 'suggested',
        flags: [],
        evidence: [evidence()],
      },
      {
        skill: 'acc.fs',
        mode: 'inferred',
        confidence: 0.6,
        status: 'needs_review',
        flags: ['inferred'],
        evidence: [
          evidence({
            mode: 'inferred',
            kind: 'indicator',
            term: 'balance sheet',
            start: 17,
            end: 30,
            originalStart: 17,
            originalEnd: 30,
          }),
        ],
      },
    ],
  }) as SkillSuggestions;

describe('skill suggestions (T-05-05)', () => {
  it('accepts a well-formed result', () => {
    expect(validateSuggestions(valid(), text.length, text.length)).toEqual([]);
  });

  it('refuses spans outside the stored text and unknown vocabulary', () => {
    const v = valid() as unknown as { skills: Record<string, unknown>[] };
    (v.skills[0]!.evidence as Record<string, unknown>[])[0]!.end = 999;
    (v.skills[1]!.flags as string[]).push('trust_me');
    v.skills[1]!.status = 'confirmed';
    const problems = validateSuggestions(v, text.length, text.length);
    expect(problems.join(';')).toMatch(/span is outside the text/);
    expect(problems.join(';')).toMatch(/flags are invalid/);
    expect(problems.join(';')).toMatch(/status is invalid/);
  });

  it('never lets an inferred or flagged skill be a plain suggestion', () => {
    const v = valid();
    v.skills[1]!.status = 'suggested';
    expect(validateSuggestions(v, text.length, text.length).join(';')).toMatch(
      /must be needs_review/,
    );
    const w = valid();
    w.skills[0]!.flags = ['negated'];
    expect(validateSuggestions(w, text.length, text.length).join(';')).toMatch(
      /must be needs_review/,
    );
  });

  it('keeps the stated/inferred distinction consistent with the evidence', () => {
    const v = valid();
    v.skills[1]!.mode = 'explicit';
    v.skills[1]!.status = 'needs_review';
    expect(validateSuggestions(v, text.length, text.length).join(';')).toMatch(
      /must be inferred without explicit evidence/,
    );
    const w = valid();
    w.skills[0]!.evidence[0]!.kind = 'indicator';
    expect(validateSuggestions(w, text.length, text.length).join(';')).toMatch(
      /mode does not match kind/,
    );
  });

  it('refuses repeated skills, bad codes, too many items and control characters', () => {
    const v = valid();
    v.skills.push({ ...v.skills[0]! });
    v.skills[0]!.evidence[0]!.context = 'bad\u0001';
    const p = validateSuggestions(v, text.length, text.length).join(';');
    expect(p).toMatch(/repeated/);
    expect(p).toMatch(/context is invalid/);
    const many = valid();
    many.skills = Array.from({ length: 61 }, () => many.skills[0]!);
    expect(validateSuggestions(many, 100, 100).join(';')).toMatch(/at most 60/);
  });

  it('is checked as part of the artifacts', () => {
    const body = {
      text,
      offsets: [...text].map((_, i) => i),
      masked: text,
      maskingVersion: 'rules-v2',
      maskedEntities: {},
      skills: { ...valid(), extractor: 'bad extractor!' },
    };
    expect(validateArtifacts(body).join(';')).toMatch(/extractor is invalid/);
    expect(validateArtifacts({ ...body, skills: valid() })).toEqual([]);
    const without: Record<string, unknown> = { ...body };
    delete without.skills;
    expect(validateArtifacts(without)).toEqual([]);
  });

  it('copies only known fields and counts without content', () => {
    const v = valid() as unknown as Record<string, unknown>;
    v.extra = 'x';
    const clean = cleanSuggestions(v as unknown as SkillSuggestions);
    expect(Object.keys(clean)).not.toContain('extra');
    expect(suggestionCounts(clean)).toEqual({
      skills: 2,
      suggested: 1,
      needsReview: 1,
      inferred: 1,
    });
    expect(spanReference('doc-1', clean.skills[0]!.evidence[0]!)).toBe('cv:doc-1#8-15');
  });
});
