'use client';
import { useRef, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';

export interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  /** Accessible name for the group, e.g. «رمز التحقق». */
  label: string;
  /** Per-box name, receives position (1-based) and total. */
  digitLabel: (position: number, total: number) => string;
  error?: string;
  disabled?: boolean;
  /** Verification running, e.g. «يُتحقق من الرمز…». Boxes are locked meanwhile. */
  loadingText?: string;
  /** Verified, e.g. «تحقّقنا من الرمز». */
  success?: string;
}

/** One box per digit, always LTR (digits are entered left to right in both languages). */
export function OtpInput({
  length = 6,
  value,
  onChange,
  label,
  digitLabel,
  error,
  disabled,
  loadingText,
  success,
}: OtpInputProps): ReactNode {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');
  const focus = (i: number): void => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();
  const setAt = (i: number, d: string): void => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join('').slice(0, length));
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Backspace' && !digits[i]) focus(i - 1);
    if (e.key === 'ArrowLeft') focus(i - 1);
    if (e.key === 'ArrowRight') focus(i + 1);
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      focus(pasted.length);
    }
  };
  return (
    <fieldset
      className="mk-otp"
      aria-invalid={error ? true : undefined}
      aria-busy={loadingText ? true : undefined}
      data-success={success && !error ? '' : undefined}
      disabled={disabled || Boolean(loadingText)}
    >
      <legend className="mk-field__label">{label}</legend>
      <div className="mk-otp__boxes" dir="ltr">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="mk-input mk-otp__box"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            aria-label={digitLabel(i + 1, length)}
            value={d}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(-1);
              setAt(i, v);
              if (v) focus(i + 1);
            }}
            onKeyDown={(e) => onKey(i, e)}
            onPaste={onPaste}
          />
        ))}
      </div>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      {loadingText && !error && (
        <p className="mk-field__status" role="status">
          <span className="mk-spinner" aria-hidden="true" />
          {loadingText}
        </p>
      )}
      {success && !error && !loadingText && (
        <p className="mk-field__success" role="status">
          <span aria-hidden="true">✓ </span>
          {success}
        </p>
      )}
    </fieldset>
  );
}
