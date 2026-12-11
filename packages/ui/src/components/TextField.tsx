import type { InputHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx.js';
import { FieldShell } from './Field.js';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
  /** Confirmation after a check (for example a commercial registration lookup). */
  success?: string;
  /** A check is running (for example a lookup); the field stays editable. */
  loading?: boolean;
  /** Phone, email, IDs and numbers render LTR inside RTL pages. */
  ltr?: boolean;
}

export function TextField({
  label,
  hint,
  error,
  success,
  loading,
  required,
  ltr,
  className,
  ...rest
}: TextFieldProps): ReactNode {
  return (
    <FieldShell label={label} hint={hint} error={error} success={success} required={required}>
      {({ inputId, describedBy, invalid, valid }) => {
        const input = (
          <input
            id={inputId}
            className={cx('mk-input', valid && 'mk-input--success', className)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-busy={loading || undefined}
            required={required}
            dir={ltr ? 'ltr' : undefined}
            {...rest}
          />
        );
        return loading ? (
          <span className="mk-input-wrap" dir={ltr ? 'ltr' : undefined}>
            {input}
            <span className="mk-spinner" aria-hidden="true" />
          </span>
        ) : (
          input
        );
      }}
    </FieldShell>
  );
}
