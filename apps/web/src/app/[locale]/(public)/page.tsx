import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <main id="main" className="mk-shell">
      <h1 className="mk-title">{t('title')}</h1>
      <p className="mk-lead">{t('lead')}</p>
      <div className="mk-actions">
        <a className="mk-btn mk-btn--primary" href={`/${locale}/employer`}>
          {t('forEstablishments')}
        </a>
        <a className="mk-btn mk-btn--secondary" href={`/${locale}/seeker`}>
          {t('forSeekers')}
        </a>
      </div>
      <p className="mk-note">{t('inviteOnly')}</p>
    </main>
  );
}
