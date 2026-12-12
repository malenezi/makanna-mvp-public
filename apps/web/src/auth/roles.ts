/**
 * Which experience each role enters (doc 09 §2) and where it lands after sign-in. Authorization of data
 * stays in the core API; this only routes and blocks experiences on the server.
 */
export type Experience = 'seeker' | 'employer' | 'reviewer' | 'admin';

const PREFIX: Record<Experience, string> = {
  seeker: '/seeker',
  employer: '/employer',
  reviewer: '/review',
  admin: '/admin',
};

export interface Principal {
  roles: string[];
  establishmentId: string | null;
}

/** The experience a locale-less path belongs to, or null for public pages. */
export function experienceForPath(path: string): Experience | null {
  for (const [exp, prefix] of Object.entries(PREFIX) as Array<[Experience, string]>) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return exp;
  }
  return null;
}

/** Employer roles act only for an establishment; without one they see nothing (as RLS does). */
export function canEnter(p: Principal, exp: Experience): boolean {
  switch (exp) {
    case 'seeker':
      return p.roles.includes('seeker');
    case 'employer':
      return (
        p.establishmentId !== null &&
        (p.roles.includes('employer_delegate') || p.roles.includes('employer_hr'))
      );
    case 'reviewer':
      return p.roles.includes('reviewer');
    case 'admin':
      // Read-only ranked lists only (D-25); administration itself moves to its own host (T-09-01).
      return p.roles.includes('platform_admin');
  }
}

/**
 * Landing path (without locale) for the principal. Administrators land on the read-only ranked lists
 * (D-25) until the administration host exists (T-09-01); users without a role (an invitation not yet
 * accepted) get null.
 */
export function landingFor(p: Principal): string | null {
  for (const exp of ['reviewer', 'employer', 'seeker', 'admin'] as const) {
    if (canEnter(p, exp)) return PREFIX[exp];
  }
  return null;
}

export const isAdmin = (p: Principal) => p.roles.includes('platform_admin');

/** Accepts only same-site paths (`/x`, never `//host` or absolute URLs) for the post-sign-in return. */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  return raw;
}

/** The role shown in the account menu. */
export function roleLabelKey(p: Principal, exp: Experience): string {
  if (exp === 'employer')
    return p.roles.includes('employer_delegate') ? 'employer_delegate' : 'employer_hr';
  if (exp === 'admin') return 'platform_admin';
  return exp;
}
