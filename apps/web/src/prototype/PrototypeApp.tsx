'use client';
import type { ReactNode } from 'react';
import {
  AccountMenu,
  AppHeader,
  AppShell,
  Banner,
  Button,
  LanguageSwitch,
  SkipLink,
} from '@makanna/ui';
import { Link, usePaths } from './links';
import { COPY } from './copy';
import { SEEKER, ESTABLISHMENT, pick, type Loc } from './data';
import { useProto } from './store';
import { SeekerScreen } from './seeker';
import { EmployerScreen } from './employer';
import { ReviewerScreen } from './reviewer';

type Role = 'seeker' | 'employer' | 'reviewer';

function ProtoBanner({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { dispatch } = useProto();
  return (
    <Banner
      tone="info"
      title={t.label}
      action={
        <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'reset' })}>
          {t.reset}
        </Button>
      }
    >
      {t.labelBody}
    </Banner>
  );
}

function Shell({
  locale,
  role,
  current,
  slug,
  children,
}: {
  locale: Loc;
  role: Role;
  current: string;
  slug: string[];
  children: ReactNode;
}): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const other: Loc = locale === 'ar' ? 'en' : 'ar';
  const nav =
    role === 'seeker'
      ? (
          [
            ['home', p('seeker'), '⌂'],
            ['profile', p('seeker', 'profile'), '◉'],
            ['nominations', p('seeker', 'nominations'), '☰'],
            ['privacy', p('seeker', 'privacy'), '⚿'],
          ] as const
        ).map(([id, href, icon]) => ({ id, href, icon, label: t.seekerNav[id] }))
      : role === 'employer'
        ? (
            [
              ['dashboard', p('employer'), '▦'],
              ['vacancies', p('employer', 'vacancies'), '☰'],
              ['establishment', p('employer', 'register'), '⌂'],
            ] as const
          ).map(([id, href, icon]) => ({ id, href, icon, label: t.employerNav[id] }))
        : (
            [
              ['queue', p('review'), '☰'],
              ['history', p('review', 'history'), '⟲'],
            ] as const
          ).map(([id, href, icon]) => ({ id, href, icon, label: t.reviewerNav[id] }));
  const name =
    role === 'seeker'
      ? pick(SEEKER.name, locale)
      : role === 'employer'
        ? pick(ESTABLISHMENT.name, locale)
        : locale === 'ar'
          ? 'مراجع تجريبي'
          : 'Demo reviewer';
  return (
    <AppShell
      skipLabel={t.skip}
      brand={locale === 'ar' ? 'مكنا' : 'MAKANNA'}
      brandHref={p()}
      title={t.roles[role]}
      languageSwitch={
        <LanguageSwitch
          label={other === 'en' ? 'English' : 'العربية'}
          href={['', other, 'prototype', ...slug].join('/')}
          lang={other}
        />
      }
      account={
        <AccountMenu
          label={t.account}
          name={name}
          role={t.roles[role]}
          LinkComponent={Link}
          items={[{ label: t.signOut, href: p() }]}
        />
      }
      navLabel={t.nav}
      menuLabel={t.menu}
      closeLabel={t.close}
      nav={nav}
      currentId={current}
      mobileNav={role === 'seeker' ? 'tabs' : 'drawer'}
      banner={<ProtoBanner locale={locale} />}
      footer={
        locale === 'ar'
          ? 'منصة سعودية خاصة. لا تمثّل جهة حكومية.'
          : 'A private Saudi platform. Not a government entity.'
      }
      LinkComponent={Link}
    >
      {children}
    </AppShell>
  );
}

/** Header without navigation, for the index and sign-in screens (R1 finding F-01). */
function BareLayout({
  locale,
  slug,
  className,
  children,
}: {
  locale: Loc;
  slug: string[];
  className?: string;
  children: ReactNode;
}): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const other: Loc = locale === 'ar' ? 'en' : 'ar';
  return (
    <>
      <SkipLink>{t.skip}</SkipLink>
      <AppHeader
        brand={locale === 'ar' ? 'مكنا' : 'MAKANNA'}
        brandHref={p()}
        languageSwitch={
          <LanguageSwitch
            label={other === 'en' ? 'English' : 'العربية'}
            href={['', other, 'prototype', ...slug].join('/')}
            lang={other}
          />
        }
        LinkComponent={Link}
      />
      <main id="main" className={className ? `mk-shell ${className}` : 'mk-shell'}>
        <ProtoBanner locale={locale} />
        {children}
      </main>
    </>
  );
}

function Index({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const rows: Array<[Role, string, string]> = [
    ['employer', t.journey.em1, p('employer', 'register')],
    ['employer', t.journey.em2, p('employer', 'vacancies', 'new')],
    ['reviewer', t.journey.rv1, p('review')],
    ['seeker', t.journey.sk1, p('seeker', 'invite')],
    ['employer', t.journey.em3, p('employer', 'vacancies', 'v1')],
    ['seeker', t.journey.sk2, p('seeker', 'nominations')],
  ];
  return (
    <BareLayout locale={locale} slug={[]}>
      <h1 className="mk-title">{t.indexTitle}</h1>
      <p className="mk-lead">{t.indexLead}</p>
      <p className="mk-note">{t.suggestedOrder}</p>
      <ol className="mk-proto-journeys">
        {rows.map(([role, title, href]) => (
          <li key={href} className="mk-proto-journey">
            <span className="mk-proto-journey__role">{t.roles[role]}</span>
            <span className="mk-proto-journey__title">{title}</span>
            <Link className="mk-btn mk-btn--secondary mk-btn--sm" href={href}>
              {t.start}
            </Link>
          </li>
        ))}
      </ol>
    </BareLayout>
  );
}

/** Screen router for /[locale]/prototype/[...slug]. */
export function PrototypeApp({ locale, slug }: { locale: Loc; slug: string[] }): ReactNode {
  const [area, ...rest] = slug;
  if (!area) return <Index locale={locale} />;
  if (area === 'seeker') {
    const screen = <SeekerScreen locale={locale} path={rest} />;
    // Sign-in screens have no navigation shell.
    if (['invite', 'sign-in', 'otp'].includes(rest[0] ?? '')) {
      return (
        <BareLayout locale={locale} slug={slug} className="mk-proto-auth">
          {screen}
        </BareLayout>
      );
    }
    const current =
      rest[0] === 'cv' || rest[0] === 'skills' || rest[0] === 'consents'
        ? 'home'
        : (rest[0] ?? 'home');
    return (
      <Shell locale={locale} role="seeker" current={current} slug={slug}>
        {screen}
      </Shell>
    );
  }
  if (area === 'employer') {
    const current =
      rest[0] === 'vacancies'
        ? 'vacancies'
        : rest[0] === 'register' || rest[0] === 'pending'
          ? 'establishment'
          : 'dashboard';
    return (
      <Shell locale={locale} role="employer" current={current} slug={slug}>
        <EmployerScreen locale={locale} path={rest} />
      </Shell>
    );
  }
  if (area === 'review') {
    return (
      <Shell
        locale={locale}
        role="reviewer"
        current={rest[0] === 'history' ? 'history' : 'queue'}
        slug={slug}
      >
        <ReviewerScreen locale={locale} path={rest} />
      </Shell>
    );
  }
  return <Index locale={locale} />;
}
