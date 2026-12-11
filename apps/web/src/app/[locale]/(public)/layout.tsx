import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SkipLink } from '@makanna/ui';
import { LocaleSwitch } from '../../../shell/LocaleSwitch';

/** Public pages (SH-01, SH-07, SH-08): brand, language switch, footer; no navigation. */
export default async function PublicLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('common');
  const shell = await getTranslations('shell');
  return (
    <>
      <SkipLink>{shell('skip')}</SkipLink>
      <div className="mk-band" aria-hidden="true" />
      <header className="mk-header">
        <a className="mk-brand" href={`/${locale}`}>
          {t('appName')}
        </a>
        <LocaleSwitch />
      </header>
      {children}
      <footer className="mk-footer">{t('privateNotice')}</footer>
    </>
  );
}
