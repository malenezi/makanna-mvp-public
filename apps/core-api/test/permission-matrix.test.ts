import { describe, expect, it } from 'vitest';
import { ROLES, allPermissions, rolesFor } from '../src/modules/identity-access';

describe('permission matrix data (doc 19 §3, OD-15 provisional)', () => {
  it('names only known roles', () => {
    for (const p of allPermissions()) for (const r of rolesFor(p)) expect(ROLES).toContain(r);
  });
  it('keeps audit verification with the administrator only', () => {
    expect(rolesFor('audit.verify')).toEqual(['platform_admin']);
  });
  it('never lets a seeker read establishment records', () => {
    expect(rolesFor('establishment.read')).not.toContain('seeker');
  });
});
