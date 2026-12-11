import { describe, expect, it } from 'vitest';
import { NAVIGATION, currentNavId, splitLocale, switchLocaleHref } from './navigation';

describe('shell navigation (T-02-09)', () => {
  it('seeker has at most four tabs (doc 09 §2.1)', () => {
    expect(NAVIGATION.seeker.length).toBeLessThanOrEqual(4);
  });

  it('splits the locale prefix', () => {
    expect(splitLocale('/ar/seeker/profile', ['ar', 'en'])).toEqual({
      locale: 'ar',
      path: '/seeker/profile',
    });
    expect(splitLocale('/en', ['ar', 'en'])).toEqual({ locale: 'en', path: '/' });
    expect(splitLocale('/x/y', ['ar', 'en'])).toEqual({ locale: undefined, path: '/x/y' });
  });

  it('selects the most specific nav item', () => {
    expect(currentNavId('seeker', '/seeker')).toBe('home');
    expect(currentNavId('seeker', '/seeker/nominations/42/offer')).toBe('nominations');
    expect(currentNavId('reviewer', '/review/history')).toBe('history');
    expect(currentNavId('reviewer', '/review/vac-1')).toBe('queue');
    expect(currentNavId('employer', '/employer/vacancies/')).toBe('vacancies');
    expect(currentNavId('employer', '/employers')).toBeUndefined();
  });

  it('keeps the page when switching language', () => {
    expect(switchLocaleHref('/seeker/profile', 'en')).toBe('/en/seeker/profile');
    expect(switchLocaleHref('/', 'ar')).toBe('/ar');
  });
});
