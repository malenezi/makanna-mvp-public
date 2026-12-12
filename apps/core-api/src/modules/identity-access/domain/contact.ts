import { createHash } from 'node:crypto';

export type Channel = 'email' | 'sms';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAUDI_MOBILE = /^(?:\+966|00966|0)(5\d{8})$/;

/** Normalizes an invitee contact or returns null when it is malformed. */
export function normalizeContact(channel: Channel, raw: string): string | null {
  const v = raw.trim();
  if (channel === 'email') return EMAIL.test(v) ? v.toLowerCase() : null;
  const m = SAUDI_MOBILE.exec(v.replace(/[\s-]/g, ''));
  return m ? `+966${m[1]}` : null;
}

/** Synthetic test contacts only (OD-21 until decided): reserved .test/.invalid domains, +966 50000 range. */
export function isSyntheticContact(channel: Channel, normalized: string): boolean {
  return channel === 'email'
    ? /\.(test|invalid)$/.test(normalized)
    : normalized.startsWith('+96650000');
}

export const contactHash = (normalized: string) =>
  createHash('sha256').update(`contact:${normalized}`).digest('hex');

/** A masked hint for lists, so the full contact never needs to be stored. */
export function contactHint(channel: Channel, normalized: string): string {
  if (channel === 'email') {
    const [user = '', domain = ''] = normalized.split('@');
    return `${user.slice(0, 1)}***@${domain}`;
  }
  return `+966 5•••••${normalized.slice(-3)}`;
}
