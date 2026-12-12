import { describe, expect, it } from 'vitest';
import { validateAuditEvent } from '../src/modules/audit/domain/audit-event';

const base = {
  actor: { id: '00000000-0000-4000-8000-000000000001', role: 'platform_admin' },
  action: 'establishment.activated',
  entity: { type: 'establishment', id: 'est-1' },
};

describe('audit event validation (BR-08)', () => {
  it('accepts a well-formed event', () => {
    expect(validateAuditEvent({ ...base, payload: { from: 'pending', to: 'active' } })).toEqual([]);
  });
  it('requires entity.event actions and a role', () => {
    expect(validateAuditEvent({ ...base, action: 'Activated' })).toContain(
      'action must look like entity.event',
    );
    expect(validateAuditEvent({ ...base, actor: { id: null, role: '' } })).toContain(
      'actor role is required',
    );
  });
  it('refuses personal data in the payload, by key and by value', () => {
    expect(validateAuditEvent({ ...base, payload: { phone: 'x' } })).toContain(
      'payload.phone is not allowed',
    );
    expect(validateAuditEvent({ ...base, payload: { note: 'call 0551234567' } })).toContain(
      'payload.note looks like personal data',
    );
    expect(validateAuditEvent({ ...base, payload: { a: [{ b: 'x@example.test' }] } })).toContain(
      'payload.a[0].b looks like personal data',
    );
  });
  it('accepts system actors with a null id', () => {
    expect(validateAuditEvent({ ...base, actor: { id: null, role: 'system' } })).toEqual([]);
  });
});
