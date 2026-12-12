/**
 * M09 consent (T-04-06, C7.1, BR-05). Consent is per purpose and per user, recorded with the version of
 * the text the person saw. The latest record decides the state; records are never changed or deleted.
 */
export type ConsentAction = 'granted' | 'declined' | 'withdrawn';

export interface ConsentState {
  action: ConsentAction;
  version: number;
}

export interface ConsentDecision {
  purpose: string;
  version: number;
  granted: boolean;
}

/** C7.2: use stops within this many hours of a withdrawal (propagation and monitoring in T-06-12). */
export const WITHDRAWAL_SLA_HOURS = 24;

/**
 * What a decision records, given the current state. Nothing is recorded when the state would not change,
 * so repeated submissions of SK-01 leave the trail clean. Declining after a grant is a withdrawal.
 */
export function nextAction(current: ConsentState | null, d: ConsentDecision): ConsentAction | null {
  if (d.granted) {
    if (current?.action === 'granted' && current.version === d.version) return null;
    return 'granted';
  }
  if (current?.action === 'granted') return 'withdrawn';
  if (current === null) return 'declined';
  return null;
}

/** Only a standing grant allows processing; a decline or a withdrawal never does (BR-05). */
export function allows(state: ConsentState | null): boolean {
  return state?.action === 'granted';
}

const PURPOSE = /^[a-z][a-z_]{1,40}$/;

export function validateDecisions(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) return ['decisions must be a non-empty list'];
  if (input.length > 20) return ['at most 20 decisions'];
  const out: string[] = [];
  const seen = new Set<string>();
  input.forEach((d: Partial<ConsentDecision> | null, i) => {
    if (!d || typeof d !== 'object') return void out.push(`decisions[${i}] must be an object`);
    if (typeof d.purpose !== 'string' || !PURPOSE.test(d.purpose))
      out.push(`decisions[${i}].purpose is invalid`);
    else if (seen.has(d.purpose)) out.push(`decisions[${i}].purpose is duplicated`);
    else seen.add(d.purpose);
    if (!Number.isInteger(d.version) || (d.version as number) < 1)
      out.push(`decisions[${i}].version is invalid`);
    if (typeof d.granted !== 'boolean') out.push(`decisions[${i}].granted must be true or false`);
  });
  return out;
}

export interface PurposeTextInput {
  titleAr: string;
  titleEn: string;
  allowsAr: string;
  allowsEn: string;
  withoutAr: string;
  withoutEn: string;
  bodyAr: string;
  bodyEn: string;
  provisional: boolean;
  reason: string;
}

export function validatePurposeText(t: Partial<PurposeTextInput> | null): string[] {
  if (!t || typeof t !== 'object') return ['body must be an object'];
  const out: string[] = [];
  const limits: Record<string, number> = {
    titleAr: 200,
    titleEn: 200,
    allowsAr: 1000,
    allowsEn: 1000,
    withoutAr: 1000,
    withoutEn: 1000,
    bodyAr: 10000,
    bodyEn: 10000,
  };
  for (const [k, max] of Object.entries(limits)) {
    const v = (t as Record<string, unknown>)[k];
    if (typeof v !== 'string' || v.trim() === '' || v.length > max) out.push(`${k} is required`);
  }
  if (typeof t.provisional !== 'boolean') out.push('provisional must be true or false');
  if (typeof t.reason !== 'string' || t.reason.trim().length < 3 || t.reason.length > 500)
    out.push('reason of 3 to 500 characters is required');
  return out;
}
