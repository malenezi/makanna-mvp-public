import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx.js';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  /** Shows a spinner, sets aria-busy and blocks clicks. Label stays visible (masdar, e.g. «حفظ»). */
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={cx('mk-btn', `mk-btn--${variant}`, size === 'sm' && 'mk-btn--sm', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="mk-spinner" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  );
}
