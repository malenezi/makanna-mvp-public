'use client';
import { useRef, type ReactNode } from 'react';
import NextLink from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { AccountMenu, AppShell, Banner, LanguageSwitch, type LinkComponent } from '@makanna/ui';
import { routing } from '../i18n/routing';
import {
  MOBILE_NAV,
  NAVIGATION,
  currentNavId,
  splitLocale,
  switchLocaleHref,
  type Experience,
} from './navigation';
import { IdleWatcher } from './IdleWatcher';

const Link: LinkComponent = ({ href, ...rest }) => <NextLink href={href} {...rest} />;

/** The signed-in account as the server read it from the session (never tokens). */
export interface ShellAccount {
  hint: string;
  /** Key under `shell.roles`. */
  roleKey: string;
}

/**
 * Shell for an authenticated experience (T-03-05). The middleware has already checked the session and
 * role on the server; this shows the account, signs out by POST, and runs the idle watcher. Screens are
 * still placeholders, so every screen carries the «بيانات توضيحية» banner.
 */
export function RoleShell({
  experience,
  account,
  children,
}: {
  experience: Experience;
  account?: ShellAccount;
  children: ReactNode;
}): ReactNode {
  const signOutForm = useRef<HTMLFormElement>(null);
  const welcome = useSearchParams()?.get('welcome') === '1';
  const auth = useTranslations('auth');
  const locale = useLocale();
  const t = useTranslations('shell');
  const common = useTranslations('common');
  const { path } = splitLocale(usePathname() ?? '/', routing.locales);
  const other = locale === 'ar' ? 'en' : 'ar';
  const nav = NAVIGATION[experience].map((e) => ({
    id: e.id,
    label: t(`${experience}.${e.id}`),
    href: `/${locale}${e.path}`,
    icon: e.icon,
  }));
  return (
    <AppShell
      skipLabel={t('skip')}
      brand={common('appName')}
      brandHref={`/${locale}${NAVIGATION[experience][0]?.path ?? ''}`}
      languageSwitch={
        // Plain link: the server must re-render <html lang dir> for the other language.
        <LanguageSwitch
          label={common('switchLanguage')}
          href={switchLocaleHref(path, other)}
          lang={other}
        />
      }
      account={
        <AccountMenu
          label={t('account')}
          // Masked identifiers are LTR text (arabic-ui: isolate numbers and IDs).
          name={account?.hint ? `\u2066${account.hint}\u2069` : t('demoAccount')}
          role={t(`roles.${account?.roleKey ?? experience}`)}
          LinkComponent={Link}
          items={[
            { label: t('settings'), href: `/${locale}/settings` },
            { label: t('howItWorks'), href: `/${locale}/how-it-works` },
            account
              ? { label: t('signOut'), onSelect: () => signOutForm.current?.requestSubmit() }
              : { label: t('signOut'), href: `/${locale}` },
          ]}
        />
      }
      navLabel={t('nav')}
      menuLabel={t('menu')}
      closeLabel={t('close')}
      nav={nav}
      currentId={currentNavId(experience, path)}
      mobileNav={MOBILE_NAV[experience]}
      banner={
        <>
          {welcome && <Banner tone="success" title={t('welcome')} />}
          <Banner tone="warning" title={t('illustrative')}>
            {t('illustrativeBody')}
          </Banner>
        </>
      }
      footer={common('privateNotice')}
      LinkComponent={Link}
    >
      {children}
      {account && (
        <>
          <form ref={signOutForm} method="post" action="/api/auth/sign-out" hidden>
            <input type="hidden" name="locale" value={locale} />
          </form>
          <IdleWatcher
            locale={locale}
            title={auth('idleTitle')}
            body={(time) => auth('idleBody', { time })}
            stay={auth('stay')}
          />
        </>
      )}
    </AppShell>
  );
}
