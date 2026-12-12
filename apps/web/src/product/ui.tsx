import { randomUUID } from 'node:crypto';
import type { ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { ErrorState, FieldShell, InlineAlert } from '@makanna/ui';
import { formatDate, type Locale } from '@makanna/i18n';
import type { Outcome } from './forms';

/** Success or error line after a server action (message keys under `app.ok` and `app.errors`). */
export async function OutcomeAlert({ outcome }: { outcome: Outcome }): Promise<ReactNode> {
  const t = await getTranslations('app');
  if (outcome.ok && t.has(`ok.${outcome.ok}`))
    return <InlineAlert tone="success" title={t(`ok.${outcome.ok}`)} />;
  if (outcome.error) {
    const key = t.has(`errors.${outcome.error}`) ? `errors.${outcome.error}` : 'errors.generic';
    return <InlineAlert tone="danger" title={t(key)} />;
  }
  return null;
}

/** Error state for a page whose data could not be read. */
export async function LoadFailed(): Promise<ReactNode> {
  const t = await getTranslations('app.common');
  return <ErrorState title={t('loadError')} body={t('loadErrorBody')} />;
}

export function Section({
  id,
  title,
  children,
  aside,
}: {
  id: string;
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}): ReactNode {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mk-proto-card mk-section">
      <div className="mk-proto-head mk-section__head">
        <h2 id={`${id}-h`} className="mk-proto-h2">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** One key per rendered form, so a double submit is one command (Idempotency-Key). */
export const IdemField = (): ReactNode => (
  <input type="hidden" name="_idem" value={`web-${randomUUID()}`} />
);

export async function fmtDate(value: string | Date | null | undefined): Promise<string> {
  if (!value) return '';
  return formatDate(new Date(value), (await getLocale()) as Locale);
}

export function fmtDateTime(value: string | Date, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Riyadh',
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date(value));
}

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
  options: Array<{ value: string; label: string }>;
  /** Label of the empty choice; omit to force a value. */
  emptyLabel?: string;
}

export function SelectField({
  label,
  hint,
  error,
  options,
  emptyLabel,
  required,
  ...rest
}: SelectFieldProps): ReactNode {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required}>
      {({ inputId, describedBy, invalid }) => (
        <select
          id={inputId}
          className="mk-input mk-select"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          {...rest}
        >
          {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  required,
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & {
  label: string;
  hint?: string;
  error?: string;
}): ReactNode {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required}>
      {({ inputId, describedBy, invalid }) => (
        <textarea
          id={inputId}
          className="mk-input mk-proto-textarea"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          rows={5}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

/** Field error text when the last submission flagged this field. */
export const fieldError = (outcome: Outcome, field: string, message: string) =>
  outcome.fields.includes(field) ? message : undefined;
