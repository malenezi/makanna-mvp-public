'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from './cx.js';

export type Tone = 'info' | 'success' | 'warning' | 'danger';
const ICON: Record<Tone, string> = { info: 'ℹ', success: '✓', warning: '!', danger: '✕' };

export interface AlertProps {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}

/** Inline alert inside content. Errors use «تعذّر …» and say what to do next. */
export function InlineAlert({ tone = 'info', title, children, action }: AlertProps): ReactNode {
  return (
    <div
      className={cx('mk-alert', `mk-alert--${tone}`)}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <span className="mk-alert__icon" aria-hidden="true">
        {ICON[tone]}
      </span>
      <div className="mk-alert__body">
        {title && <p className="mk-alert__title">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="mk-alert__action">{action}</div>}
    </div>
  );
}

export interface BannerProps extends AlertProps {
  onDismiss?: () => void;
  dismissLabel?: string;
}

/** Page-wide banner at the top of the content area (e.g. «بيانات توضيحية»). */
export function Banner({ onDismiss, dismissLabel, ...rest }: BannerProps): ReactNode {
  return (
    <div className="mk-banner">
      <InlineAlert
        {...rest}
        action={
          onDismiss ? (
            <button
              type="button"
              className="mk-icon-btn"
              aria-label={dismissLabel}
              onClick={onDismiss}
            >
              ✕
            </button>
          ) : (
            rest.action
          )
        }
      />
    </div>
  );
}

export interface ToastProps {
  tone?: Tone;
  message: string;
  onClose: () => void;
  closeLabel: string;
  /** ms; 0 keeps it until closed. Errors never auto-close. */
  duration?: number;
}

/** Toast for completed actions, phrased as an outcome («حُفظت التغييرات»), never «تم الحفظ». */
export function Toast({
  tone = 'success',
  message,
  onClose,
  closeLabel,
  duration = 5000,
}: ToastProps): ReactNode {
  useEffect(() => {
    if (tone === 'danger' || duration === 0) return;
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [tone, duration, onClose]);
  return (
    <div
      className={cx('mk-toast', `mk-toast--${tone}`)}
      role={tone === 'danger' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span>{message}</span>
      <button type="button" className="mk-icon-btn" aria-label={closeLabel} onClick={onClose}>
        ✕
      </button>
    </div>
  );
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  closeLabel: string;
  /** Drawer slides from the inline-end edge (left in Arabic, right in English). */
  variant?: 'dialog' | 'drawer';
  /** Navigation drawers open from the inline-start edge, next to where the side nav sits. */
  drawerSide?: 'start' | 'end';
}

/**
 * Modal built on <dialog>: focus moves inside on open, Escape closes, focus returns to the opener
 * on close (browser behaviour of showModal), background is inert.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel,
  variant = 'dialog',
  drawerSide = 'end',
}: DialogProps): ReactNode {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
      d.querySelector<HTMLElement>(
        '[data-autofocus], button, [href], input, select, textarea',
      )?.focus();
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
      (opener.current as HTMLElement | null)?.focus?.();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={cx(
        'mk-dialog',
        variant === 'drawer' && 'mk-dialog--drawer',
        variant === 'drawer' && drawerSide === 'start' && 'mk-dialog--drawer-start',
      )}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <header className="mk-dialog__head">
        <h2 id={titleId} className="mk-dialog__title">
          {title}
        </h2>
        <button type="button" className="mk-icon-btn" aria-label={closeLabel} onClick={onClose}>
          ✕
        </button>
      </header>
      {description && (
        <p id={descId} className="mk-dialog__desc">
          {description}
        </p>
      )}
      <div className="mk-dialog__body">{children}</div>
      {footer && <footer className="mk-dialog__foot">{footer}</footer>}
    </dialog>
  );
}

export function Skeleton({ lines = 3, label }: { lines?: number; label: string }): ReactNode {
  return (
    <div className="mk-skeleton" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="mk-skeleton__line" style={{ inlineSize: `${100 - i * 15}%` }} />
      ))}
    </div>
  );
}

export interface StateProps {
  title: string;
  body?: string;
  action?: ReactNode;
}

/** Empty state: says what will appear here and the next step. */
export function EmptyState({ title, body, action }: StateProps): ReactNode {
  return (
    <section className="mk-state" aria-label={title}>
      <p className="mk-state__title">{title}</p>
      {body && <p className="mk-state__body">{body}</p>}
      {action}
    </section>
  );
}

/** Error state: «تعذّر …» + what the user can do; never blames the user, never shows codes alone. */
export function ErrorState({ title, body, action }: StateProps): ReactNode {
  return (
    <section className="mk-state mk-state--error" role="alert">
      <p className="mk-state__title">{title}</p>
      {body && <p className="mk-state__body">{body}</p>}
      {action}
    </section>
  );
}
