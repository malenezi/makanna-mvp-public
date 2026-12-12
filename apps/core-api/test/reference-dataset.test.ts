import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type TaxonomyDataset, validateDataset } from '../src/modules/reference-data';

const SAMPLE = resolve(__dirname, '../../../data/reference/dev-sample-v0/taxonomy.json');
const load = (): TaxonomyDataset => JSON.parse(readFileSync(SAMPLE, 'utf8')) as TaxonomyDataset;

describe('reference dataset validation (T-04-03)', () => {
  it('accepts the development sample and flags it as a sample', () => {
    const d = load();
    expect(validateDataset(d)).toEqual([]);
    expect(d.version.sample).toBe(true);
    for (const l of d.localizationDecisions ?? []) expect(l.source).toMatch(/not an official/i);
  });

  it('reports every problem at once', () => {
    const d = load();
    d.occupations.push({ code: 'x.one', familyCode: 'nope', nameAr: 'وظيفة' });
    d.skills.push({ ...d.skills[0]! });
    d.economicActivities.push({ code: 'bad code', nameAr: '' });
    d.localizationDecisions = [
      {
        occupationCode: 'missing',
        ratioPercent: 120,
        establishmentThreshold: 1.5,
        effectiveDate: '2026-02-30',
        source: '',
        sourceUpdated: 'yesterday',
      },
    ];
    const problems = validateDataset(d);
    expect(problems).toEqual(
      expect.arrayContaining([
        'occupations[10].familyCode is unknown',
        `skills[30].code ${d.skills[0]!.code} is duplicated`,
        'economicActivities[8].code is invalid',
        'economicActivities[8].nameAr is required',
        'localizationDecisions[0].occupationCode is unknown',
        'localizationDecisions[0].ratioPercent must be between 0 and 100',
        'localizationDecisions[0].establishmentThreshold must be a whole number',
        'localizationDecisions[0].effectiveDate is not a date',
        'localizationDecisions[0].sourceUpdated is not a date',
        'localizationDecisions[0].source is required',
      ]),
    );
  });

  it('refuses a dataset without a version or families', () => {
    expect(validateDataset(null)).toEqual(['dataset must be an object']);
    const problems = validateDataset({
      jobFamilies: [],
      occupations: [],
      skills: [],
      economicActivities: [],
    });
    expect(problems).toContain('version is required');
    expect(problems).toContain('jobFamilies must not be empty');
  });
});
