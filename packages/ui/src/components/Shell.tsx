'use client';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
} from 'react';
import { cx } from './cx.js';
import { Dialog } from './Feedback.js';

/** Lets the app pass its router link (e.g. next-intl Link); plain <a> by default. */
export type LinkComponent = ComponentType<
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
>;
const A: LinkComponent = (props) => <a {...props} />;

export interface NavItem {
  id: string;
  label: string;
  href: string;
  /** Decorative glyph; the label carries the meaning. */
  icon?: ReactNode;
  /** A number shows a count; 'dot' shows an attention dot. Always paired with badgeLabel. */
  badge?: number | 'dot';
  /** Spoken text for the badge, e.g. «إجراءان مطلوبان». */
  badgeLabel?: string;
}

function NavBadge({ item }: { item: NavItem }): ReactNode {
  if (item.badge === undefined || item.badge === 0) return null;
  return (
    <>
      <span
        className={cx('mk-nav__badge', item.badge === 'dot' && 'mk-nav__badge--dot')}
        aria-hidden="true"
      >
        {item.badge === 'dot' ? '' : <bdi>{item.badge}</bdi>}
      </span>
      {item.badgeLabel && <span className="mk-sr-only">{`، ${item.badgeLabel}`}</span>}
    </>
  );
}

/** First focusable element on every page: jumps over header and navigation. */
export function SkipLink({ href = '#main', children }: { href?: string; children: ReactNode }) {
  return (
    <a className="mk-skip" href={href}>
      {children}
    </a>
  );
}

export interface LanguageSwitchProps {
  /** Name of the other language written in that language («English» / «العربية»). */
  label: string;
  href: string;
  /** BCP 47 code of the target language. */
  lang: string;
  LinkComponent?: LinkComponent;
}

export function LanguageSwitch({ label, href, lang, LinkComponent: L = A }: LanguageSwitchProps) {
  return (
    <L className="mk-langswitch" href={href} hrefLang={lang} lang={lang}>
      {label}
    </L>
  );
}

export interface AccountMenuItem {
  label: string;
  href?: string;
  onSelect?: () => void;
}

export interface AccountMenuProps {
  /** Accessible name of the trigger, e.g. «قائمة الحساب». */
  label: string;
  name: string;
  /** Role line under the name, e.g. «مفوض المنشأة». */
  role?: string;
  items: AccountMenuItem[];
  LinkComponent?: LinkComponent;
}

/**
 * Disclosure-pattern account menu (button + list of links), not an ARIA menu: simpler for screen
 * readers and works without arrow-key handling. Escape and outside clicks close it.
 */
export function AccountMenu({ label, name, role, items, LinkComponent: L = A }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  return (
    <div
      className="mk-account"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="mk-account__trigger"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label}: ${name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="mk-account__avatar" aria-hidden="true">
          {name.trim().charAt(0)}
        </span>
        <span className="mk-account__name">{name}</span>
        <span className="mk-account__caret" aria-hidden="true">
          ▾
        </span>
      </button>
      <div id={id} className="mk-account__panel" hidden={!open}>
        <p className="mk-account__who">
          <span className="mk-account__panel-name">{name}</span>
          {role && <span className="mk-account__role">{role}</span>}
        </p>
        <ul className="mk-account__list">
          {items.map((item) => (
            <li key={item.label}>
              {item.href ? (
                <L className="mk-account__item" href={item.href}>
                  {item.label}
                </L>
              ) : (
                <button
                  type="button"
                  className="mk-account__item"
                  onClick={() => {
                    setOpen(false);
                    item.onSelect?.();
                  }}
                >
                  {item.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export interface SideNavProps {
  /** Landmark name, e.g. «التنقل الرئيسي». */
  label: string;
  items: NavItem[];
  currentId?: string;
  LinkComponent?: LinkComponent;
}

/** Desktop navigation on the inline-start edge (right in Arabic, left in English). */
export function SideNav({ label, items, currentId, LinkComponent: L = A }: SideNavProps) {
  return (
    <nav className="mk-sidenav" aria-label={label}>
      <ul className="mk-sidenav__list">
        {items.map((item) => (
          <li key={item.id}>
            <L
              className="mk-sidenav__link"
              href={item.href}
              aria-current={item.id === currentId ? 'page' : undefined}
            >
              {item.icon && (
                <span className="mk-nav__icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="mk-nav__label">{item.label}</span>
              <NavBadge item={item} />
            </L>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Seeker mobile tab bar: at most four destinations (doc 09 §2.1). */
export function BottomTabs({ label, items, currentId, LinkComponent: L = A }: SideNavProps) {
  const tabs = items.slice(0, 4);
  return (
    <nav className="mk-tabbar" aria-label={label}>
      <ul className="mk-tabbar__list">
        {tabs.map((item) => (
          <li key={item.id}>
            <L
              className="mk-tabbar__link"
              href={item.href}
              aria-current={item.id === currentId ? 'page' : undefined}
            >
              <span className="mk-tabbar__icon" aria-hidden="true">
                {item.icon}
                <NavBadge item={{ ...item, badgeLabel: undefined }} />
              </span>
              <span className="mk-nav__label">{item.label}</span>
              {item.badgeLabel && item.badge ? (
                <span className="mk-sr-only">{`، ${item.badgeLabel}`}</span>
              ) : null}
            </L>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({
  label,
  items,
  LinkComponent: L = A,
}: {
  label: string;
  items: Crumb[];
  LinkComponent?: LinkComponent;
}) {
  return (
    <nav className="mk-crumbs" aria-label={label}>
      <ol className="mk-crumbs__list">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="mk-crumbs__item">
              {last || !c.href ? (
                <span aria-current={last ? 'page' : undefined}>{c.label}</span>
              ) : (
                <L href={c.href}>{c.label}</L>
              )}
              {!last && (
                <span className="mk-crumbs__sep mk-mirror" aria-hidden="true">
                  ›
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface AppHeaderProps {
  brand: ReactNode;
  brandHref: string;
  /** Short page title shown beside the brand on wide screens. */
  title?: string;
  languageSwitch: ReactNode;
  account?: ReactNode;
  /** Mobile drawer trigger for non-seeker experiences. */
  menuButton?: ReactNode;
  LinkComponent?: LinkComponent;
}

/** Header: logo at start, page title, language switch and account menu at end (doc 09 §2). */
export function AppHeader({
  brand,
  brandHref,
  title,
  languageSwitch,
  account,
  menuButton,
  LinkComponent: L = A,
}: AppHeaderProps) {
  return (
    <header className="mk-appheader">
      <div className="mk-appheader__start">
        {menuButton}
        <L className="mk-appheader__brand" href={brandHref}>
          {brand}
        </L>
        {title && <span className="mk-appheader__title">{title}</span>}
      </div>
      <div className="mk-appheader__end">
        {languageSwitch}
        {account}
      </div>
    </header>
  );
}

export interface AppShellProps {
  skipLabel: string;
  brand: ReactNode;
  brandHref: string;
  title?: string;
  languageSwitch: ReactNode;
  account?: ReactNode;
  navLabel: string;
  nav: NavItem[];
  currentId?: string;
  /** Seekers get a bottom tab bar on mobile; other experiences get a drawer. */
  mobileNav?: 'tabs' | 'drawer';
  menuLabel?: string;
  closeLabel?: string;
  breadcrumbs?: ReactNode;
  /** Page-wide notices such as «بيانات توضيحية». */
  banner?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  LinkComponent?: LinkComponent;
}

export function AppShell({
  skipLabel,
  brand,
  brandHref,
  title,
  languageSwitch,
  account,
  navLabel,
  nav,
  currentId,
  mobileNav = 'drawer',
  menuLabel = '',
  closeLabel = '',
  breadcrumbs,
  banner,
  footer,
  children,
  LinkComponent,
}: AppShellProps) {
  const [drawer, setDrawer] = useState(false);
  const menuButton =
    mobileNav === 'drawer' ? (
      <button
        type="button"
        className="mk-icon-btn mk-appheader__menu"
        aria-label={menuLabel}
        aria-expanded={drawer}
        onClick={() => setDrawer(true)}
      >
        ☰
      </button>
    ) : undefined;
  return (
    <div className={cx('mk-app', mobileNav === 'tabs' && 'mk-app--tabs')}>
      <SkipLink>{skipLabel}</SkipLink>
      <div className="mk-app__band" aria-hidden="true" />
      <AppHeader
        brand={brand}
        brandHref={brandHref}
        title={title}
        languageSwitch={languageSwitch}
        account={account}
        menuButton={menuButton}
        LinkComponent={LinkComponent}
      />
      <div className="mk-app__body">
        <aside className="mk-app__side">
          <SideNav
            label={navLabel}
            items={nav}
            currentId={currentId}
            LinkComponent={LinkComponent}
          />
        </aside>
        <main id="main" className="mk-app__main" tabIndex={-1}>
          {banner}
          {breadcrumbs}
          {children}
        </main>
      </div>
      {footer && <footer className="mk-app__footer">{footer}</footer>}
      {mobileNav === 'tabs' ? (
        <BottomTabs
          label={navLabel}
          items={nav}
          currentId={currentId}
          LinkComponent={LinkComponent}
        />
      ) : (
        <Dialog
          open={drawer}
          onClose={() => setDrawer(false)}
          title={navLabel}
          closeLabel={closeLabel}
          variant="drawer"
          drawerSide="start"
        >
          <SideNav
            label={navLabel}
            items={nav}
            currentId={currentId}
            LinkComponent={LinkComponent}
          />
        </Dialog>
      )}
    </div>
  );
}

export type SystemStateVariant =
  'session-expired' | 'denied' | 'not-found' | 'error' | 'maintenance';
const STATE_ICON: Record<SystemStateVariant, string> = {
  'session-expired': '⏱',
  denied: '⊘',
  'not-found': '?',
  error: '!',
  maintenance: '⚙',
};

export interface SystemStateProps {
  variant: SystemStateVariant;
  title: string;
  /** One sentence: what happened and what to do. */
  body: string;
  /** Exactly one action: sign in, home or retry (SH-07). */
  action: ReactNode;
  /** Shown on generic errors so support can trace the request; never shown alone. */
  correlationId?: string;
  correlationLabel?: string;
}

/**
 * SH-07 system states. "Not found" is also used for records the user may not see, so the page
 * never discloses that a record exists.
 */
export function SystemState({
  variant,
  title,
  body,
  action,
  correlationId,
  correlationLabel,
}: SystemStateProps) {
  return (
    <section
      className={cx('mk-sysstate', `mk-sysstate--${variant}`)}
      aria-labelledby={`mk-sysstate-${variant}`}
    >
      <span className="mk-sysstate__icon" aria-hidden="true">
        {STATE_ICON[variant]}
      </span>
      <h1 id={`mk-sysstate-${variant}`} className="mk-sysstate__title">
        {title}
      </h1>
      <p className="mk-sysstate__body">{body}</p>
      <div className="mk-sysstate__action">{action}</div>
      {correlationId && (
        <p className="mk-sysstate__ref">
          {correlationLabel}{' '}
          <bdi dir="ltr" className="mk-sysstate__code">
            {correlationId}
          </bdi>
        </p>
      )}
    </section>
  );
}
