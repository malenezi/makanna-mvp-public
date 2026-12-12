import { describe, expect, it } from 'vitest';
import {
  contactHint,
  isSyntheticContact,
  normalizeContact,
} from '../src/modules/identity-access/domain/contact';
import { decideInvitation } from '../src/modules/identity-access/domain/invitation-policy';

const A = '00000000-0000-4000-8000-0000000000e1';
const B = '00000000-0000-4000-8000-0000000000e2';
const admin = { roles: ['platform_admin'] as const, establishmentId: null };
const delegateA = { roles: ['employer_delegate'] as const, establishmentId: A };
const hrA = { roles: ['employer_hr'] as const, establishmentId: A };
const both = ['platform', 'establishment'] as const;

describe('who may invite whom (doc 19 §10, OD-15 provisional; OD-21 configurable)', () => {
  it('admin invites delegates and HR for an establishment, reviewers and admins without one', () => {
    expect(
      decideInvitation(admin, { role: 'employer_delegate', establishmentId: A }, both),
    ).toMatchObject({ ok: true, source: 'platform' });
    expect(
      decideInvitation(admin, { role: 'employer_delegate', establishmentId: null }, both),
    ).toMatchObject({ ok: false, reason: 'establishment_required' });
    expect(
      decideInvitation(admin, { role: 'reviewer', establishmentId: null }, both),
    ).toMatchObject({ ok: true });
    expect(
      decideInvitation(admin, { role: 'platform_admin', establishmentId: A }, both),
    ).toMatchObject({ ok: false });
  });
  it('a delegate invites HR officers for their own establishment only', () => {
    expect(
      decideInvitation(delegateA, { role: 'employer_hr', establishmentId: null }, both),
    ).toEqual({ ok: true, source: 'establishment', establishmentId: A });
    expect(
      decideInvitation(delegateA, { role: 'employer_hr', establishmentId: B }, both),
    ).toMatchObject({ ok: false });
  });
  it('a delegate cannot grant delegate, reviewer or admin roles', () => {
    for (const role of ['employer_delegate', 'reviewer', 'platform_admin'] as const) {
      expect(decideInvitation(delegateA, { role, establishmentId: null }, both)).toMatchObject({
        ok: false,
        reason: 'role_not_grantable',
      });
    }
  });
  it('HR officers and seekers invite nobody', () => {
    expect(decideInvitation(hrA, { role: 'employer_hr', establishmentId: A }, both).ok).toBe(false);
    expect(
      decideInvitation(
        { roles: ['seeker'], establishmentId: null },
        { role: 'seeker', establishmentId: null },
        both,
      ).ok,
    ).toBe(false);
  });
  it('seeker invitation sources follow the OD-21 setting', () => {
    expect(
      decideInvitation(delegateA, { role: 'seeker', establishmentId: null }, both),
    ).toMatchObject({ ok: true, source: 'establishment' });
    expect(
      decideInvitation(delegateA, { role: 'seeker', establishmentId: null }, ['platform']),
    ).toMatchObject({ ok: false, reason: 'seeker_source_disabled' });
    expect(
      decideInvitation(admin, { role: 'seeker', establishmentId: null }, ['establishment']),
    ).toMatchObject({ ok: false, reason: 'seeker_source_disabled' });
  });
});

describe('invitee contacts', () => {
  it('normalizes emails and Saudi mobiles', () => {
    expect(normalizeContact('email', ' Seeker1@Makanna.TEST ')).toBe('seeker1@makanna.test');
    expect(normalizeContact('sms', '050 000 1234')).toBe('+966500001234');
    expect(normalizeContact('sms', '12345')).toBeNull();
  });
  it('accepts only synthetic contacts while OD-21 is open', () => {
    expect(isSyntheticContact('email', 'a@makanna.test')).toBe(true);
    expect(isSyntheticContact('email', 'a@gmail.com')).toBe(false);
    expect(isSyntheticContact('sms', '+966500001234')).toBe(true);
    expect(isSyntheticContact('sms', '+966551234567')).toBe(false);
  });
  it('keeps only a masked hint', () => {
    expect(contactHint('email', 'seeker1@makanna.test')).toBe('s***@makanna.test');
    expect(contactHint('sms', '+966500001234')).toBe('+966 5•••••234');
  });
});
