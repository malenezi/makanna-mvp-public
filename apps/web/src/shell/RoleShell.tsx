'use client';
import type { ReactNode } from 'react';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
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

const Link: LinkComponent = ({ href, ...rest }) => <NextLink href={href} {...rest} />;

/**
 * Shell for an authenticated experience. Identity comes from the auth module (MS-2); until then the
 * account menu shows a demo account and every screen carries the «بيانات توضيحية» banner.
 */
export function RoleShell({
  experience,
  children,
}: {
  experience: Experience;
  children: ReactNode;
}): ReactNode {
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
          name={t('demoAccount')}
          role={t(`roles.${experience}`)}
          LinkComponent={Link}
          items={[
            { label: t('settings'), href: `/${locale}/settings` },
            { label: t('howItWorks'), href: `/${locale}/how-it-works` },
            { label: t('signOut'), href: `/${locale}` },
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
        <Banner tone="warning" title={t('illustrative')}>
          {t('illustrativeBody')}
        </Banner>
      }
      footer={common('privateNotice')}
      LinkComponent={Link}
    >
      {children}
    </AppShell>
  );
}
