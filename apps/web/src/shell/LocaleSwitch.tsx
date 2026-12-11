'use client';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSwitch } from '@makanna/ui';
import { routing } from '../i18n/routing';
import { splitLocale, switchLocaleHref } from './navigation';

/** Language switch that keeps the current page. */
export function LocaleSwitch(): ReactNode {
  const locale = useLocale();
  const t = useTranslations('common');
  const { path } = splitLocale(usePathname() ?? '/', routing.locales);
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <LanguageSwitch label={t('switchLanguage')} href={switchLocaleHref(path, other)} lang={other} />
  );
}
