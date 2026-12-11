import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';
import ar from '@makanna/i18n/messages/ar.json';
import en from '@makanna/i18n/messages/en.json';

const catalogues = { ar, en } as const;

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    timeZone: 'Asia/Riyadh',
    messages: catalogues[locale],
  };
});
