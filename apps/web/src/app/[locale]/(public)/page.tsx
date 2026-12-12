import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';

/** SH-01: what MAKANNA is, and sign-in. No registration (C1.8): joining is by invitation. */
export default async function Home({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ signedOut?: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  const { signedOut } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <main id="main" className="mk-shell">
      {signedOut === '1' && (
        <p className="mk-note" role="status">
          {t('signedOut')}
        </p>
      )}
      <h1 className="mk-title">{t('title')}</h1>
      <p className="mk-lead">{t('lead')}</p>
      <div className="mk-actions">
        <a className="mk-btn mk-btn--primary" href={`/api/auth/sign-in?locale=${locale}`}>
          {t('signIn')}
        </a>
      </div>
      <p className="mk-note">{t('inviteOnly')}</p>
    </main>
  );
}
