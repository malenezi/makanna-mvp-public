import { describe, expect, it } from 'vitest';
import {
  ESTABLISHMENT_STATUSES,
  TRANSITIONS,
  type EstablishmentAction,
  findTransition,
  missingForSubmission,
  validateRegistrationPatch,
} from '../src/modules/establishments/domain/establishment';

const ACTIONS: EstablishmentAction[] = ['submit', 'activate', 'reject', 'suspend', 'reinstate'];
const BANDS = ['micro', 'small', 'medium', 'large'];

/** Every (status, action) pair: the allowed ones and nothing else (100 % of the state machine). */
const EXPECTED: Record<string, string | undefined> = {
  'draft:submit': 'pending',
  'rejected:submit': 'pending',
  'pending:activate': 'active',
  'pending:reject': 'rejected',
  'active:suspend': 'suspended',
  'suspended:reinstate': 'active',
};

describe('establishment lifecycle (T-04-05, C1.7)', () => {
  for (const from of ESTABLISHMENT_STATUSES)
    for (const action of ACTIONS)
      it(`${from} --${action}--> ${EXPECTED[`${from}:${action}`] ?? 'refused'}`, () => {
        expect(findTransition(from, action)?.to).toBe(EXPECTED[`${from}:${action}`]);
      });

  it('requires a reason exactly for reject and suspend, and leaves decisions to the administrator', () => {
    expect(
      TRANSITIONS.filter((t) => t.reasonRequired)
        .map((t) => t.action)
        .sort(),
    ).toEqual(['reject', 'suspend']);
    for (const t of TRANSITIONS) expect(t.by).toBe(t.action === 'submit' ? 'delegate' : 'admin');
  });

  it('has no way out of active except suspension', () => {
    expect(TRANSITIONS.filter((t) => t.from === 'active').map((t) => t.to)).toEqual(['suspended']);
  });
});

describe('registration data (EM-01)', () => {
  it('accepts valid fields and checks the CR number by format only', () => {
    expect(
      validateRegistrationPatch(
        {
          nameAr: 'شركة الأفق التجريبية',
          nameEn: null,
          crNumber: '1010123456',
          economicActivityCode: 'G',
          sizeBand: 'small',
          city: 'الرياض',
          contactName: 'سارة التجريبية',
          contactEmail: 'sara@example.test',
        },
        BANDS,
      ),
    ).toEqual([]);
  });

  it('reports each invalid field', () => {
    expect(
      validateRegistrationPatch(
        {
          nameAr: '  ',
          crNumber: '12345',
          sizeBand: 'huge',
          contactEmail: 'not-an-email',
          status: 'active',
        },
        BANDS,
      ).sort(),
    ).toEqual(
      [
        'contactEmail is invalid',
        'crNumber is invalid',
        'nameAr is invalid',
        'sizeBand is invalid',
        'status is not editable',
      ].sort(),
    );
    expect(validateRegistrationPatch({ crNumber: '١٠١٠١٢٣٤٥٦' }, BANDS)).toEqual([
      'crNumber is invalid',
    ]);
  });

  it('lists what is missing before submission', () => {
    expect(
      missingForSubmission({
        nameAr: 'منشأة',
        nameEn: null,
        crNumber: '1010123456',
        economicActivityCode: null,
        sizeBand: 'small',
        city: '',
        contactName: 'اسم',
        contactEmail: null,
      }),
    ).toEqual(['economicActivityCode', 'city', 'contactEmail']);
  });
});
