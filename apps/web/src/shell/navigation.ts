/**
 * Navigation per experience (doc 09 §2). Labels are message keys under `shell.<experience>`;
 * routes are relative to the locale prefix. The admin entry holds only the read-only ranked lists (D-25);
 * administration runs on its own host later (T-09-01).
 */
export type Experience = 'seeker' | 'employer' | 'reviewer' | 'admin';

export interface NavEntry {
  id: string;
  /** Route without the locale prefix. */
  path: string;
  icon: string;
}

export const NAVIGATION: Record<Experience, NavEntry[]> = {
  seeker: [
    { id: 'home', path: '/seeker', icon: '⌂' },
    { id: 'profile', path: '/seeker/profile', icon: '◉' },
    { id: 'nominations', path: '/seeker/nominations', icon: '☰' },
    { id: 'privacy', path: '/seeker/privacy', icon: '⚿' },
  ],
  employer: [
    { id: 'dashboard', path: '/employer', icon: '▦' },
    { id: 'vacancies', path: '/employer/vacancies', icon: '☰' },
    { id: 'establishment', path: '/employer/establishment', icon: '⌂' },
  ],
  reviewer: [
    { id: 'queue', path: '/review', icon: '☰' },
    { id: 'history', path: '/review/history', icon: '⟲' },
  ],
  admin: [{ id: 'rankedLists', path: '/admin', icon: '☰' }],
};

/** Seekers use a bottom tab bar on mobile (≤ 4 items); other experiences use a drawer. */
export const MOBILE_NAV: Record<Experience, 'tabs' | 'drawer'> = {
  seeker: 'tabs',
  employer: 'drawer',
  reviewer: 'drawer',
  admin: 'drawer',
};

/** Splits `/ar/seeker/profile` into the locale and the path without it. */
export function splitLocale(
  pathname: string,
  locales: readonly string[],
): {
  locale: string | undefined;
  path: string;
} {
  const [, first, ...rest] = pathname.split('/');
  if (first && locales.includes(first)) return { locale: first, path: `/${rest.join('/')}` };
  return { locale: undefined, path: pathname || '/' };
}

/**
 * Current nav item: the longest entry path that is a prefix of the current path, so
 * `/review/history` selects history, not the queue at `/review`.
 */
export function currentNavId(experience: Experience, path: string): string | undefined {
  const clean = path.replace(/\/+$/, '') || '/';
  let best: NavEntry | undefined;
  for (const entry of NAVIGATION[experience]) {
    if (clean === entry.path || clean.startsWith(`${entry.path}/`)) {
      if (!best || entry.path.length > best.path.length) best = entry;
    }
  }
  return best?.id;
}

/** Same page in the other language (full navigation, so the server sets lang and dir). */
export function switchLocaleHref(path: string, target: string): string {
  return `/${target}${path === '/' ? '' : path}`;
}
