/**
 * M02 establishment (T-04-05, C3.1, C1.7). `pending` is the RFP's pending_activation. Only `active`
 * establishments publish vacancies (BR-06); that guard lives with vacancies (T-04-10) and reads `status`.
 */
export const ESTABLISHMENT_STATUSES = [
  'draft',
  'pending',
  'active',
  'suspended',
  'rejected',
] as const;
export type EstablishmentStatus = (typeof ESTABLISHMENT_STATUSES)[number];

export type EstablishmentAction = 'submit' | 'activate' | 'reject' | 'suspend' | 'reinstate';

export interface Transition {
  from: EstablishmentStatus;
  action: EstablishmentAction;
  to: EstablishmentStatus;
  /** Who may take it: the establishment's delegate or the platform administrator. */
  by: 'delegate' | 'admin';
  reasonRequired: boolean;
}

/**
 * The whole lifecycle as data (CLAUDE.md §7). Migration 0007 enforces the same pairs in the database.
 * Rejection and suspension always carry a reason that the delegate sees (AD-02, EM-02).
 */
export const TRANSITIONS: readonly Transition[] = [
  { from: 'draft', action: 'submit', to: 'pending', by: 'delegate', reasonRequired: false },
  { from: 'rejected', action: 'submit', to: 'pending', by: 'delegate', reasonRequired: false },
  { from: 'pending', action: 'activate', to: 'active', by: 'admin', reasonRequired: false },
  { from: 'pending', action: 'reject', to: 'rejected', by: 'admin', reasonRequired: true },
  { from: 'active', action: 'suspend', to: 'suspended', by: 'admin', reasonRequired: true },
  { from: 'suspended', action: 'reinstate', to: 'active', by: 'admin', reasonRequired: false },
];

export function findTransition(
  from: EstablishmentStatus,
  action: EstablishmentAction,
): Transition | undefined {
  return TRANSITIONS.find((t) => t.from === from && t.action === action);
}

/** The delegate edits registration data before activation, after a rejection, and in the active profile. */
export const EDITABLE_STATUSES: readonly EstablishmentStatus[] = [
  'draft',
  'pending',
  'rejected',
  'active',
];

export const CR_NUMBER = /^[0-9]{10}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegistrationData {
  nameAr: string;
  nameEn: string | null;
  crNumber: string | null;
  economicActivityCode: string | null;
  sizeBand: string | null;
  city: string | null;
  contactName: string | null;
  contactEmail: string | null;
}

export const REGISTRATION_FIELDS = [
  'nameAr',
  'nameEn',
  'crNumber',
  'economicActivityCode',
  'sizeBand',
  'city',
  'contactName',
  'contactEmail',
] as const satisfies readonly (keyof RegistrationData)[];

export interface Establishment extends RegistrationData {
  id: string;
  status: EstablishmentStatus;
  statusReason: string | null;
  submittedAt: Date | null;
  activatedAt: Date | null;
  createdAt: Date;
}

const short = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max;

/** Field-level problems in a partial update (format only; the CR number is never verified). */
export function validateRegistrationPatch(
  patch: Record<string, unknown>,
  sizeBands: readonly string[],
): string[] {
  const out: string[] = [];
  for (const k of Object.keys(patch))
    if (!(REGISTRATION_FIELDS as readonly string[]).includes(k)) out.push(`${k} is not editable`);
  const optional = (k: string, ok: (v: unknown) => boolean) => {
    if (k in patch && patch[k] !== null && !ok(patch[k])) out.push(`${k} is invalid`);
  };
  if ('nameAr' in patch && !short(patch.nameAr, 200)) out.push('nameAr is invalid');
  optional('nameEn', (v) => short(v, 200));
  optional('crNumber', (v) => typeof v === 'string' && CR_NUMBER.test(v));
  optional('economicActivityCode', (v) => short(v, 64));
  optional('sizeBand', (v) => typeof v === 'string' && sizeBands.includes(v));
  optional('city', (v) => short(v, 100));
  optional('contactName', (v) => short(v, 200));
  optional('contactEmail', (v) => typeof v === 'string' && v.length <= 254 && EMAIL.test(v));
  return out;
}

/** Fields that must be present before submission for activation (EM-01 required fields). */
export function missingForSubmission(e: RegistrationData): string[] {
  const required: (keyof RegistrationData)[] = [
    'nameAr',
    'crNumber',
    'economicActivityCode',
    'sizeBand',
    'city',
    'contactName',
    'contactEmail',
  ];
  return required.filter((k) => e[k] === null || e[k] === '');
}
