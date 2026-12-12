import { describe, expect, it } from 'vitest';
import { canEnter, experienceForPath, landingFor, safeNext } from './roles';

const p = (roles: string[], establishmentId: string | null = null) => ({ roles, establishmentId });
const EST = '00000000-0000-4000-8000-000000000001';

describe('role routing (T-03-05)', () => {
  it('maps paths to experiences, public pages to none', () => {
    expect(experienceForPath('/seeker')).toBe('seeker');
    expect(experienceForPath('/seeker/privacy')).toBe('seeker');
    expect(experienceForPath('/employer/vacancies/1')).toBe('employer');
    expect(experienceForPath('/review')).toBe('reviewer');
    expect(experienceForPath('/reviewer')).toBeNull();
    expect(experienceForPath('/invitation/abc')).toBeNull();
    expect(experienceForPath('/')).toBeNull();
  });

  it('each role enters only its own experience', () => {
    expect(canEnter(p(['seeker']), 'seeker')).toBe(true);
    expect(canEnter(p(['seeker']), 'employer')).toBe(false);
    expect(canEnter(p(['seeker']), 'reviewer')).toBe(false);
    expect(canEnter(p(['employer_hr'], EST), 'employer')).toBe(true);
    expect(canEnter(p(['employer_delegate'], EST), 'employer')).toBe(true);
    expect(canEnter(p(['employer_hr'], EST), 'seeker')).toBe(false);
    expect(canEnter(p(['reviewer']), 'reviewer')).toBe(true);
    expect(canEnter(p(['reviewer']), 'employer')).toBe(false);
    expect(canEnter(p(['platform_admin']), 'reviewer')).toBe(false);
    expect(canEnter(p([]), 'seeker')).toBe(false);
  });

  it('an employer role without an establishment enters nothing', () => {
    expect(canEnter(p(['employer_hr']), 'employer')).toBe(false);
    expect(landingFor(p(['employer_hr']))).toBeNull();
  });

  it('lands each role in its experience; administrators on the read-only ranked lists (D-25); no role, nothing', () => {
    expect(landingFor(p(['seeker']))).toBe('/seeker');
    expect(landingFor(p(['employer_delegate'], EST))).toBe('/employer');
    expect(landingFor(p(['reviewer']))).toBe('/review');
    expect(landingFor(p(['platform_admin']))).toBe('/admin');
    expect(canEnter(p(['platform_admin']), 'admin')).toBe(true);
    expect(canEnter(p(['reviewer']), 'admin')).toBe(false);
    expect(canEnter(p(['employer_delegate'], EST), 'admin')).toBe(false);
    expect(landingFor(p([]))).toBeNull();
  });

  it('returns only to same-site paths after sign-in', () => {
    expect(safeNext('/ar/invitation/x')).toBe('/ar/invitation/x');
    expect(safeNext('//evil.example')).toBeNull();
    expect(safeNext('https://evil.example')).toBeNull();
    expect(safeNext('/\\evil.example')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
});
