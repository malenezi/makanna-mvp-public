'use client';
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx.js';
import type { Tone } from './Feedback.js';

/* ---------- Status badge ---------- */

/**
 * Status set is provisional (OD-03): statuses, labels and tones come from configuration,
 * never hard-coded here. `PROVISIONAL_STATUS_TONES` mirrors the RFP baseline (doc 18).
 */
export type StatusTone = Tone | 'neutral' | 'brand';
export const PROVISIONAL_STATUS_TONES: Record<string, StatusTone> = {
  matched: 'neutral',
  approved_shared: 'brand',
  interview_scheduled: 'info',
  interviewed: 'info',
  offer_issued: 'warning',
  offer_accepted: 'success',
  joined: 'success',
  closed: 'neutral',
};

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: StatusTone;
}): ReactNode {
  return <span className={cx('mk-badge', `mk-badge--${tone}`)}>{label}</span>;
}

/* ---------- Data table ---------- */

export interface Column<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Numbers, dates, IDs: isolated LTR and aligned to the end. */
  numeric?: boolean;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: Array<Column<Row>>;
  rows: Row[];
  rowKey: (row: Row) => string;
  /** Below 40rem the table becomes a list of cards (one per row, header as label). */
  responsive?: boolean;
}

export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  responsive = true,
}: DataTableProps<Row>): ReactNode {
  return (
    <div className={cx('mk-table-wrap', responsive && 'mk-table-wrap--responsive')}>
      <table className="mk-table">
        <caption className="mk-table__caption">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cx(c.numeric && 'mk-num')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} data-label={c.header} className={cx(c.numeric && 'mk-num')}>
                  {c.numeric ? <bdi dir="ltr">{c.cell(r)}</bdi> : c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Tabs ---------- */

export interface TabsProps {
  label: string;
  tabs: Array<{ id: string; label: string; content: ReactNode; count?: number }>;
  selected: string;
  onSelect: (id: string) => void;
}

/** WAI-ARIA tabs; arrow keys follow reading direction (ArrowLeft moves forward in RTL). */
export function Tabs({ label, tabs, selected, onSelect }: TabsProps): ReactNode {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number): void => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let next = i;
    if (e.key === fwd) next = (i + 1) % tabs.length;
    else if (e.key === back) next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    const t = tabs[next];
    if (!t) return;
    onSelect(t.id);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div className="mk-tabs">
      <div role="tablist" aria-label={label} className="mk-tabs__list" ref={list}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-controls={`${base}-panel-${t.id}`}
            aria-selected={t.id === selected}
            tabIndex={t.id === selected ? 0 : -1}
            className="mk-tabs__tab"
            onClick={() => onSelect(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
            {t.count !== undefined && (
              <span className="mk-tabs__count">
                <bdi>{t.count}</bdi>
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== selected}
          className="mk-tabs__panel"
          tabIndex={0}
        >
          {t.id === selected && t.content}
        </div>
      ))}
    </div>
  );
}

/* ---------- Filter chips ---------- */

export interface FilterChipsProps {
  label: string;
  chips: Array<{ id: string; label: string }>;
  onRemove: (id: string) => void;
  removeLabel: (chip: string) => string;
  onClearAll?: () => void;
  clearAllLabel?: string;
}

/** Applied filters stay visible (BR-07): each one removable, with a clear-all action. */
export function FilterChips({
  label,
  chips,
  onRemove,
  removeLabel,
  onClearAll,
  clearAllLabel,
}: FilterChipsProps): ReactNode {
  if (chips.length === 0) return null;
  return (
    <div className="mk-chips" role="group" aria-label={label}>
      {chips.map((c) => (
        <span key={c.id} className="mk-chip">
          {c.label}
          <button
            type="button"
            className="mk-chip__remove"
            aria-label={removeLabel(c.label)}
            onClick={() => onRemove(c.id)}
          >
            ✕
          </button>
        </span>
      ))}
      {onClearAll && (
        <button type="button" className="mk-link mk-chips__clear" onClick={onClearAll}>
          {clearAllLabel}
        </button>
      )}
    </div>
  );
}

/* ---------- Status timeline ---------- */

export interface TimelineItem {
  id: string;
  title: string;
  /** Pre-formatted date (formatDate from @makanna/i18n). */
  when?: string;
  by?: string;
  state: 'done' | 'current' | 'upcoming';
}

export function StatusTimeline({
  label,
  items,
}: {
  label: string;
  items: TimelineItem[];
}): ReactNode {
  return (
    <ol className="mk-timeline" aria-label={label}>
      {items.map((i) => (
        <li
          key={i.id}
          className={cx('mk-timeline__item', `mk-timeline__item--${i.state}`)}
          aria-current={i.state === 'current' ? 'step' : undefined}
        >
          <span className="mk-timeline__dot" aria-hidden="true" />
          <div>
            <p className="mk-timeline__title">{i.title}</p>
            {(i.when || i.by) && (
              <p className="mk-timeline__meta">
                {i.when && <bdi>{i.when}</bdi>}
                {i.when && i.by && ' · '}
                {i.by}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Stepper ---------- */

export function Stepper({
  label,
  steps,
  current,
  stepOf,
}: {
  label: string;
  steps: string[];
  current: number;
  stepOf: (n: number, total: number) => string;
}): ReactNode {
  return (
    <nav aria-label={label}>
      <p className="mk-sr-only">{stepOf(current + 1, steps.length)}</p>
      <ol className="mk-stepper">
        {steps.map((s, i) => (
          <li
            key={s}
            className={cx(
              'mk-stepper__step',
              i < current && 'is-done',
              i === current && 'is-current',
            )}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className="mk-stepper__num" aria-hidden="true">
              {i < current ? '✓' : i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ---------- Pagination ---------- */

export interface PaginationProps {
  label: string;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  prevLabel: string;
  nextLabel: string;
  pageLabel: (n: number) => string;
}

/**
 * Directional arrows use non-bidi-mirrored glyphs (← →) flipped in RTL by `.mk-mirror`.
 * (‹ › are mirrored by the bidi algorithm already, so flipping them again would point the wrong way.)
 */
export function Pagination({
  label,
  page,
  pageCount,
  onPage,
  prevLabel,
  nextLabel,
  pageLabel,
}: PaginationProps): ReactNode {
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1,
  );
  return (
    <nav aria-label={label} className="mk-pagination">
      <button
        type="button"
        className="mk-btn mk-btn--ghost mk-btn--sm"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <span className="mk-mirror" aria-hidden="true">
          ←
        </span>
        {prevLabel}
      </button>
      <ul className="mk-pagination__pages">
        {pages.map((p, i) => (
          <li key={p}>
            {i > 0 && (pages[i - 1] ?? 0) < p - 1 && <span aria-hidden="true">…</span>}
            <button
              type="button"
              className={cx('mk-pagination__page', p === page && 'is-current')}
              aria-current={p === page ? 'page' : undefined}
              aria-label={pageLabel(p)}
              onClick={() => onPage(p)}
            >
              {p}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="mk-btn mk-btn--ghost mk-btn--sm"
        disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}
      >
        {nextLabel}
        <span className="mk-mirror" aria-hidden="true">
          →
        </span>
      </button>
    </nav>
  );
}
