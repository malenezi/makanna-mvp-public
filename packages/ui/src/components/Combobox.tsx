'use client';
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { matchesQuery } from '@makanna/i18n';
import { FieldShell } from './Field.js';

export interface ComboboxOption {
  value: string;
  label: string;
}

export interface ComboboxProps {
  label: string;
  hint?: string;
  error?: string;
  options: ComboboxOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  /** Shown when nothing matches, e.g. «لا نتائج مطابقة». */
  emptyText: string;
  placeholder?: string;
  disabled?: boolean;
}

/** ARIA 1.2 combobox with Arabic-normalized filtering (hamza, taa marbuta, diacritics folded). */
export function Combobox({
  label,
  hint,
  error,
  options,
  value,
  onChange,
  emptyText,
  placeholder,
  disabled,
}: ComboboxProps): ReactNode {
  const listId = useId();
  const selected = options.find((o) => o.value === value);
  const [query, setQuery] = useState(selected?.label ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const filtered = useMemo(
    () => options.filter((o) => matchesQuery(o.label, query)),
    [options, query],
  );

  const choose = (o: ComboboxOption): void => {
    onChange(o.value);
    setQuery(o.label);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open && filtered[active]) {
      e.preventDefault();
      choose(filtered[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ inputId, describedBy, invalid }) => (
        <div className="mk-combobox">
          <input
            id={inputId}
            className="mk-input"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            placeholder={placeholder}
            disabled={disabled}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setOpen(true);
              if (e.target.value === '') onChange(null);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKey}
          />
          {open && (
            <ul className="mk-combobox__list" id={listId} role="listbox" aria-label={label}>
              {filtered.length === 0 ? (
                <li className="mk-combobox__empty" role="presentation">
                  {emptyText}
                </li>
              ) : (
                filtered.map((o, i) => (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={o.value === value}
                    data-active={i === active ? '' : undefined}
                    className="mk-combobox__option"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(o);
                    }}
                  >
                    {o.label}
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </FieldShell>
  );
}
