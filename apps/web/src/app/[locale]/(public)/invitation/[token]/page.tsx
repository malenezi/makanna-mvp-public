import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { formatDate, type Locale } from '@makanna/i18n';
import { SystemState } from '@makanna/ui';
import { authConfig } from '../../../../../auth/config';
import { currentSession } from '../../../../../auth/server';

export const dynamic = 'force-dynamic';

interface Preview {
  role: string;
  establishmentName: { ar: string; en: string | null } | null;
  state: 'pending' | 'expired' | 'accepted' | 'revoked';
  expiresAt: string;
}
type Outcome = 'invalid' | 'expired' | 'used' | 'revoked' | 'error';

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

async function loadPreview(token: string): Promise<Preview | 'invalid' | 'error'> {
  if (!TOKEN.test(token)) return 'invalid';
  try {
    const res = await fetch(
      `${authConfig().coreApiUrl}/api/v1/invitations/preview/${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    );
    if (res.status === 404) return 'invalid';
    if (!res.ok) return 'error';
    return (await res.json()) as Preview;
  } catch {
    return 'error';
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'invitation' });
  return { title: t('title'), robots: { index: false } };
}

/**
 * SH-05 «قبول الدعوة» (J-SK-1 step 1, C1.8). Shows what is being granted before sign-in; acceptance
 * happens only after sign-in, and only for the person the invitation was sent to (checked by the API).
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ outcome?: string }>;
}): Promise<ReactNode> {
  const { locale, token } = await params;
  const { outcome: rawOutcome } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'invitation' });
  const preview = await loadPreview(token);
  const session = await currentSession();
  const page = `/${locale}/invitation/${token}`;
  const signInHref = `/api/auth/sign-in?locale=${locale}&next=${encodeURIComponent(page)}`;

  const stateOutcome: Outcome | null =
    preview === 'invalid' || preview === 'error'
      ? preview
      : preview.state === 'expired'
        ? 'expired'
        : preview.state === 'accepted'
          ? 'used'
          : preview.state === 'revoked'
            ? 'revoked'
            : null;
  const outcome =
    (['invalid', 'expired', 'used', 'revoked', 'error'] as const).find((o) => o === rawOutcome) ??
    stateOutcome;

  if (outcome || typeof preview === 'string') {
    const o: Outcome = outcome ?? 'error';
    const action =
      o === 'error' ? (
        <a className="mk-btn mk-btn--primary" href={page}>
          {t('retry')}
        </a>
      ) : o === 'used' ? (
        <a className="mk-btn mk-btn--primary" href={`/api/auth/sign-in?locale=${locale}`}>
          {t('signIn')}
        </a>
      ) : (
        <a className="mk-btn mk-btn--primary" href={`/${locale}`}>
          {t('home')}
        </a>
      );
    return (
      <main id="main" className="mk-shell">
        <SystemState
          variant={o === 'error' ? 'error' : 'not-found'}
          title={t(`${o}Title`)}
          body={t(`${o}Body`)}
          action={action}
        />
      </main>
    );
  }

  const p = preview;
  const establishment = p.establishmentName
    ? locale === 'en' && p.establishmentName.en
      ? p.establishmentName.en
      : p.establishmentName.ar
    : null;
  return (
    <main id="main" className="mk-shell mk-invitation">
      <h1 className="mk-title">{t('title')}</h1>
      <p className="mk-lead">{p.role === 'seeker' ? t('bodySeeker') : t('bodyStaff')}</p>
      <dl className="mk-facts">
        <div>
          <dt>{t('role')}</dt>
          <dd data-testid="invitation-role">{t(`roles.${p.role}`)}</dd>
        </div>
        {establishment && (
          <div>
            <dt>{t('establishment')}</dt>
            <dd>
              <bdi>{establishment}</bdi>
            </dd>
          </div>
        )}
        <div>
          <dt>{t('expires')}</dt>
          <dd>
            <bdi>{formatDate(new Date(p.expiresAt), locale as Locale)}</bdi>
          </dd>
        </div>
      </dl>
      <p className="mk-note">{t('privacy')}</p>
      {session ? (
        <>
          <p className="mk-note">
            {t.rich('signedInAs', {
              hint: session.hint,
              id: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
            })}
          </p>
          <div className="mk-actions">
            <form method="post" action="/api/invitation/accept">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="mk-btn mk-btn--primary">
                {t('accept')}
              </button>
            </form>
            <form method="post" action="/api/auth/sign-out">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="mk-btn mk-btn--secondary">
                {t('otherAccount')}
              </button>
            </form>
          </div>
        </>
      ) : (
        <>
          <p className="mk-note">{t('signInHint')}</p>
          <div className="mk-actions">
            <a className="mk-btn mk-btn--primary" href={signInHref}>
              {t('continue')}
            </a>
          </div>
        </>
      )}
    </main>
  );
}
