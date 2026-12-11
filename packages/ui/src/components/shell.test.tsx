import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  AccountMenu,
  AppShell,
  BottomTabs,
  Breadcrumbs,
  Button,
  LanguageSwitch,
  SideNav,
  SystemState,
  type NavItem,
} from './index.js';

const nav: NavItem[] = [
  { id: 'home', label: 'الرئيسية', href: '/ar/seeker' },
  {
    id: 'profile',
    label: 'ملفي',
    href: '/ar/seeker/profile',
    badge: 'dot',
    badgeLabel: 'الملف غير مكتمل',
  },
  {
    id: 'nominations',
    label: 'ترشيحاتي',
    href: '/ar/seeker/nominations',
    badge: 2,
    badgeLabel: 'إجراءان مطلوبان',
  },
  { id: 'privacy', label: 'الخصوصية', href: '/ar/seeker/privacy' },
  { id: 'extra', label: 'زائد', href: '/ar/x' },
];

function shell(mobileNav: 'tabs' | 'drawer') {
  return render(
    <div dir="rtl" lang="ar">
      <AppShell
        skipLabel="التخطي إلى المحتوى الرئيسي"
        brand="مكنا"
        brandHref="/ar"
        languageSwitch={<LanguageSwitch label="English" href="/en/seeker" lang="en" />}
        account={
          <AccountMenu
            label="قائمة الحساب"
            name="سارة العتيبي"
            items={[
              { label: 'الإعدادات', href: '/ar/settings' },
              { label: 'تسجيل الخروج', onSelect: () => {} },
            ]}
          />
        }
        navLabel="التنقل الرئيسي"
        menuLabel="فتح قائمة التنقل"
        closeLabel="إغلاق"
        nav={nav.slice(0, 4)}
        currentId="nominations"
        mobileNav={mobileNav}
      >
        <h1>ترشيحاتي</h1>
      </AppShell>
    </div>,
  );
}

describe('app shell (T-02-09)', () => {
  it('has skip link first, landmarks, current page and no axe violations', async () => {
    const { container } = shell('tabs');
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('التخطي إلى المحتوى الرئيسي');
    expect(links[0]).toHaveAttribute('href', '#main');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    const navs = screen.getAllByRole('navigation', { name: 'التنقل الرئيسي' });
    expect(navs).toHaveLength(2); // side nav + bottom tabs (CSS shows one per viewport)
    for (const n of navs) {
      expect(within(n).getByRole('link', { current: 'page' })).toHaveTextContent('ترشيحاتي');
    }
    // jsdom applies no CSS, so both navs are exposed here; in the browser one is display:none per
    // viewport (the Playwright axe run checks landmark-unique for real).
    expect(
      await axe(container, { rules: { 'landmark-unique': { enabled: false } } }),
    ).toHaveNoViolations();
  });

  it('badges are announced through text, not colour alone', () => {
    render(<SideNav label="التنقل" items={nav} currentId="home" />);
    expect(screen.getByRole('link', { name: /ترشيحاتي.*إجراءان مطلوبان/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ملفي.*الملف غير مكتمل/ })).toBeInTheDocument();
  });

  it('bottom tabs show at most four destinations', () => {
    render(<BottomTabs label="التنقل" items={nav} />);
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it('language switch declares the target language', () => {
    render(<LanguageSwitch label="English" href="/en" lang="en" />);
    const a = screen.getByRole('link', { name: 'English' });
    expect(a).toHaveAttribute('lang', 'en');
    expect(a).toHaveAttribute('hreflang', 'en');
  });

  it('account menu opens, closes on Escape and returns focus', async () => {
    const user = userEvent.setup();
    const out = vi.fn();
    render(
      <AccountMenu
        label="قائمة الحساب"
        name="سارة"
        items={[
          { label: 'الإعدادات', href: '/ar/settings' },
          { label: 'تسجيل الخروج', onSelect: out },
        ]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'قائمة الحساب: سارة' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'الإعدادات' })).toBeNull();
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.tab();
    expect(screen.getByRole('link', { name: 'الإعدادات' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(out).toHaveBeenCalledOnce();
  });

  it('drawer navigation opens from the menu button', async () => {
    const user = userEvent.setup();
    shell('drawer');
    await user.click(screen.getByRole('button', { name: 'فتح قائمة التنقل' }));
    const dialog = screen.getByRole('dialog', { name: 'التنقل الرئيسي' });
    expect(within(dialog).getByRole('link', { current: 'page' })).toHaveTextContent('ترشيحاتي');
  });

  it('breadcrumbs mark the last item as the current page', () => {
    render(
      <Breadcrumbs
        label="مسار التنقل"
        items={[{ label: 'الرئيسية', href: '/ar' }, { label: 'ترشيحاتي' }]}
      />,
    );
    expect(screen.getByRole('navigation', { name: 'مسار التنقل' })).toBeInTheDocument();
    expect(screen.getByText('ترشيحاتي')).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('system states have a heading, one action and an isolated reference', async () => {
    const { container } = render(
      <div dir="rtl" lang="ar">
        <SystemState
          variant="error"
          title="تعذّر تحميل الصفحة"
          body="أعِد المحاولة بعد قليل."
          action={<Button>إعادة المحاولة</Button>}
          correlationId="c0a8-4f1e"
          correlationLabel="الرقم المرجعي:"
        />
      </div>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'تعذّر تحميل الصفحة' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('c0a8-4f1e').tagName).toBe('BDI');
    expect(await axe(container)).toHaveNoViolations();
  });
});
