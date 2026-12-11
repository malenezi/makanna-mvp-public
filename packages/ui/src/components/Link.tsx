import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx.js';

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  external?: boolean;
}

export function Link({ external, className, children, ...rest }: LinkProps): ReactNode {
  return (
    <a
      className={cx('mk-link', className)}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
