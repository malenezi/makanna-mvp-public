import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx.js';

export interface ChoiceProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  hint?: string;
  /** For a required checkbox left unticked, e.g. «وافق على الشروط للمتابعة». */
  error?: string;
}

function Choice({
  type,
  label,
  hint,
  error,
  className,
  id,
  ...rest
}: ChoiceProps & { type: 'checkbox' | 'radio' }): ReactNode {
  const errorId = `${useId()}-error`;
  const control = (
    <label className={cx('mk-choice', className)} htmlFor={id}>
      <input
        {...rest}
        id={id}
        type={type}
        className={`mk-choice__${type}`}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={error ? errorId : rest['aria-describedby']}
      />
      <span className="mk-choice__text">
        <span>{label}</span>
        {hint && <span className="mk-field__hint">{hint}</span>}
      </span>
    </label>
  );
  if (!error) return control;
  return (
    <div className="mk-field" data-invalid="">
      {control}
      <p className="mk-field__error" id={errorId} role="alert">
        {error}
      </p>
    </div>
  );
}

export const Checkbox = (p: ChoiceProps): ReactNode => <Choice type="checkbox" {...p} />;
export const Radio = (p: ChoiceProps): ReactNode => <Choice type="radio" {...p} />;

export interface RadioGroupProps {
  legend: string;
  name: string;
  value?: string;
  onChange?: (value: string) => void;
  options: Array<{ value: string; label: string; hint?: string; disabled?: boolean }>;
  /** E.g. «اختر نوع العمل». */
  error?: string;
}

export function RadioGroup({
  legend,
  name,
  value,
  onChange,
  options,
  error,
}: RadioGroupProps): ReactNode {
  const errorId = `${useId()}-error`;
  return (
    <fieldset
      className="mk-group"
      data-invalid={error ? '' : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="mk-field__label">{legend}</legend>
      {options.map((o) => (
        <Radio
          key={o.value}
          name={name}
          value={o.value}
          label={o.label}
          hint={o.hint}
          disabled={o.disabled}
          checked={value === undefined ? undefined : value === o.value}
          onChange={() => onChange?.(o.value)}
          aria-invalid={error ? true : undefined}
        />
      ))}
      {error && (
        <p className="mk-field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, checked, onChange, disabled }: SwitchProps): ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="mk-switch"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="mk-switch__track" aria-hidden="true">
        <span className="mk-switch__thumb" />
      </span>
      <span>{label}</span>
    </button>
  );
}
