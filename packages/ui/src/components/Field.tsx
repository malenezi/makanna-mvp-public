import { useId, type ReactNode } from 'react';

export interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string;
  /** Confirmation after a check, e.g. «الرقم صالح». Ignored while an error is shown. */
  success?: string;
  required?: boolean;
  requiredLabel?: string;
  children: (ids: {
    inputId: string;
    describedBy: string | undefined;
    invalid: boolean;
    valid: boolean;
  }) => ReactNode;
}

/** Label, hint (imperative, e.g. «أدخل رقم جوالك») and error («تعذّر …») wiring shared by all inputs. */
export function FieldShell({
  label,
  hint,
  error,
  success,
  required,
  requiredLabel = '*',
  children,
}: FieldShellProps): ReactNode {
  const ok = Boolean(success) && !error;
  const base = useId();
  const inputId = `${base}-input`;
  const hintId = hint ? `${base}-hint` : undefined;
  const errorId = error ? `${base}-error` : undefined;
  const successId = ok ? `${base}-success` : undefined;
  const describedBy = [hintId, errorId, successId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="mk-field" data-invalid={error ? '' : undefined}>
      <label className="mk-field__label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="mk-field__req" aria-hidden="true">
            {' '}
            {requiredLabel}
          </span>
        )}
      </label>
      {hint && (
        <p className="mk-field__hint" id={hintId}>
          {hint}
        </p>
      )}
      {children({ inputId, describedBy, invalid: Boolean(error), valid: ok })}
      {error && (
        <p className="mk-field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
      {ok && (
        <p className="mk-field__success" id={successId} role="status">
          <span aria-hidden="true">✓ </span>
          {success}
        </p>
      )}
    </div>
  );
}
