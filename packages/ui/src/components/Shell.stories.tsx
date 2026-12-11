import type { Meta, StoryObj } from '@storybook/react';
import {
  AccountMenu,
  AppShell,
  Banner,
  Breadcrumbs,
  Button,
  EmptyState,
  LanguageSwitch,
  SystemState,
  type NavItem,
} from './index.js';
import { copy, type Locale } from './copy.js';

const meta: Meta = { title: 'Shell', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;
const L = (g: Record<string, unknown>): Locale => (g.locale as Locale) ?? 'ar';

function seekerNav(t: (typeof copy)[Locale]['shell']): NavItem[] {
  return [
    { id: 'home', label: t.home, href: '#home', icon: '⌂' },
    {
      id: 'profile',
      label: t.profile,
      href: '#profile',
      icon: '◉',
      badge: 'dot',
      badgeLabel: t.profileIncomplete,
    },
    {
      id: 'nominations',
      label: t.nominations,
      href: '#nominations',
      icon: '☰',
      badge: 2,
      badgeLabel: t.actionNeeded,
    },
    { id: 'privacy', label: t.privacy, href: '#privacy', icon: '⚿' },
  ];
}

function SeekerShell({ locale }: { locale: Locale }) {
  const t = copy[locale].shell;
  return (
    <AppShell
      skipLabel={t.skip}
      brand={t.brand}
      brandHref="#home"
      title={t.pageTitle}
      languageSwitch={
        <LanguageSwitch label={t.lang} href="#" lang={locale === 'ar' ? 'en' : 'ar'} />
      }
      account={
        <AccountMenu
          label={t.account}
          name={t.user}
          role={t.seekerRole}
          items={[
            { label: t.settings, href: '#settings' },
            { label: t.howItWorks, href: '#how' },
            { label: t.signOut, onSelect: () => {} },
          ]}
        />
      }
      navLabel={t.nav}
      nav={seekerNav(t)}
      currentId="nominations"
      mobileNav="tabs"
      breadcrumbs={
        <Breadcrumbs
          label={t.crumbs}
          items={[
            { label: t.home, href: '#home' },
            { label: t.nominations, href: '#nominations' },
            { label: t.nominationDetail },
          ]}
        />
      }
      banner={<Banner tone="warning" title={t.illustrative} />}
      footer={t.privateNotice}
    >
      <h1 style={{ marginBlockStart: 0 }}>{t.pageTitle}</h1>
      <EmptyState title={t.nominations} body={t.body} />
    </AppShell>
  );
}

const fullBleed = { fullBleed: true };

export const SeekerShellDesktop: Story = {
  parameters: fullBleed,
  render: (_, { globals }) => <SeekerShell locale={L(globals)} />,
};

export const SeekerShellMobile: Story = {
  parameters: fullBleed,
  render: (_, { globals }) => <SeekerShell locale={L(globals)} />,
};

export const EmployerShellMobile: Story = {
  parameters: fullBleed,
  render: (_, { globals }) => {
    const t = copy[L(globals)].shell;
    return (
      <AppShell
        skipLabel={t.skip}
        brand={t.brand}
        brandHref="#"
        languageSwitch={
          <LanguageSwitch label={t.lang} href="#" lang={L(globals) === 'ar' ? 'en' : 'ar'} />
        }
        account={
          <AccountMenu
            label={t.account}
            name={t.employer}
            role={t.employerRole}
            items={[{ label: t.signOut, onSelect: () => {} }]}
          />
        }
        navLabel={t.nav}
        menuLabel={t.menu}
        closeLabel={copy[L(globals)].close}
        nav={[
          { id: 'dash', label: t.dashboard, href: '#', icon: '▦' },
          { id: 'vac', label: t.vacancies, href: '#', icon: '☰' },
          { id: 'est', label: t.establishment, href: '#', icon: '⌂' },
        ]}
        currentId="dash"
        mobileNav="drawer"
      >
        <h1 style={{ marginBlockStart: 0 }}>{t.dashboard}</h1>
      </AppShell>
    );
  },
};

export const SystemStates: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)].shell;
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(18rem, 1fr))' }}>
        <SystemState
          variant="session-expired"
          title={t.expiredTitle}
          body={t.expiredBody}
          action={<Button>{t.signIn}</Button>}
        />
        <SystemState
          variant="denied"
          title={t.deniedTitle}
          body={t.deniedBody}
          action={<Button variant="secondary">{t.backHome}</Button>}
        />
        <SystemState
          variant="not-found"
          title={t.notFoundTitle}
          body={t.notFoundBody}
          action={<Button variant="secondary">{t.backHome}</Button>}
        />
        <SystemState
          variant="error"
          title={t.errorTitle}
          body={t.errorBody}
          action={<Button>{t.retry}</Button>}
          correlationId="c0a8-4f1e-9b2d"
          correlationLabel={t.reference}
        />
        <SystemState
          variant="maintenance"
          title={t.maintenanceTitle}
          body={t.maintenanceBody}
          action={<Button variant="secondary">{t.retry}</Button>}
        />
      </div>
    );
  },
};
