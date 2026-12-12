import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SystemState } from '@makanna/ui';

export const dynamic = 'force-dynamic';

/** Signed in, but no experience applies: an invitation not yet accepted, or an administrator (T-09-01). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reason?: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  const { reason } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'auth' });
  const admin = reason === 'admin';
  return (
    <main id="main" className="mk-shell">
      <SystemState
        variant="denied"
        title={t(admin ? 'adminTitle' : 'noAccessTitle')}
        body={t(admin ? 'adminBody' : 'noAccessBody')}
        action={
          <form method="post" action="/api/auth/sign-out">
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="mk-btn mk-btn--primary">
              {t('signOut')}
            </button>
          </form>
        }
      />
    </main>
  );
}
