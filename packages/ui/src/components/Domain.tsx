'use client';
import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { cx } from './cx.js';
import { StatusBadge } from './DataDisplay.js';

/* All copy arrives from the message catalogue; these components hold no wording of their own. */

/* ---------- Evidence and reasons ---------- */

/** Opens the evidence drawer for a reason. The quoted span is the candidate's own text, bidi-isolated. */
export function EvidenceChip({ label, onOpen }: { label: string; onOpen: () => void }): ReactNode {
  return (
    <button type="button" className="mk-evidence" onClick={onOpen}>
      <span aria-hidden="true">❝</span>
      <bdi>{label}</bdi>
    </button>
  );
}

export type ReasonKind = 'positive' | 'neutral' | 'missing';
const REASON_ICON: Record<ReasonKind, string> = { positive: '✓', neutral: '•', missing: '○' };

export interface ReasonCardProps {
  kind: ReasonKind;
  /** e.g. «مهارة أساسية» */
  tag: string;
  /** Reason text; dynamic spans (skills, years) are wrapped in <bdi> by the caller's formatter. */
  children: ReactNode;
  evidence?: ReactNode;
}

/** One reason for one candidate. Never contains another candidate's data (BR-03: no ranking text). */
export function ReasonCard({ kind, tag, children, evidence }: ReasonCardProps): ReactNode {
  return (
    <article className={cx('mk-reason', `mk-reason--${kind}`)}>
      <span className="mk-reason__icon" aria-hidden="true">
        {REASON_ICON[kind]}
      </span>
      <div className="mk-reason__body">
        <span className="mk-reason__tag">{tag}</span>
        <p className="mk-reason__text">{children}</p>
        {evidence && <div className="mk-reason__evidence">{evidence}</div>}
      </div>
    </article>
  );
}

/** Matched skill or gap. Gaps use warning ink, never red: a gap is information, not a failure. */
export function ReasonChip({ kind, label }: { kind: 'match' | 'gap'; label: string }): ReactNode {
  return (
    <span className={cx('mk-rchip', `mk-rchip--${kind}`)}>
      <span aria-hidden="true">{kind === 'match' ? '✓' : '△'}</span>
      <bdi>{label}</bdi>
    </span>
  );
}

/* ---------- Fit and score ---------- */

export type FitBand = 'high' | 'good' | 'moderate';
const FIT_SEGMENTS: Record<FitBand, number> = { high: 3, good: 2, moderate: 1 };

/** Three-segment bar plus text label; never colour alone. Bands are provisional (OD-16). */
export function FitMarker({
  band,
  label,
  caption,
}: {
  band: FitBand;
  label: string;
  caption: string;
}): ReactNode {
  const n = FIT_SEGMENTS[band];
  return (
    <span className="mk-fit" aria-label={`${caption}: ${label}`} role="img">
      <span className="mk-fit__bar" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx('mk-fit__seg', i <= n && 'is-on')} />
        ))}
      </span>
      <span aria-hidden="true">{label}</span>
    </span>
  );
}

export interface ScoreComponent {
  key: string;
  label: string;
  /** 0–1 */
  value: number;
}

export interface ScoreDisplayProps {
  /** Reviewer view shows the composite number and components; employer view shows only the fit band. */
  audience: 'reviewer' | 'employer';
  composite: number;
  compositeLabel: string;
  components: ScoreComponent[];
  fit: { band: FitBand; label: string; caption: string };
  version?: ReactNode;
}

export function ScoreDisplay({
  audience,
  composite,
  compositeLabel,
  components,
  fit,
  version,
}: ScoreDisplayProps): ReactNode {
  return (
    <section className="mk-score" aria-label={compositeLabel}>
      {audience === 'reviewer' ? (
        <>
          <p className="mk-score__composite">
            <span>{compositeLabel}</span>
            <bdi dir="ltr" className="mk-score__number">
              {Math.round(composite * 100)}
            </bdi>
          </p>
          <ul className="mk-score__bars">
            {components.map((c) => (
              <li key={c.key}>
                <span className="mk-score__label">{c.label}</span>
                <span
                  className="mk-score__track"
                  role="meter"
                  aria-label={c.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(c.value * 100)}
                >
                  <span
                    className="mk-score__fill"
                    style={{ inlineSize: `${Math.round(c.value * 100)}%` }}
                  />
                </span>
                <bdi dir="ltr" className="mk-score__value">
                  {Math.round(c.value * 100)}
                </bdi>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <FitMarker {...fit} />
      )}
      {version}
    </section>
  );
}

/** Model and scoring-config versions, isolated LTR values (AI-12 traceability). */
export function VersionStamp({
  label,
  model,
  config,
}: {
  label: (m: ReactNode, c: ReactNode) => ReactNode;
  model: string;
  config: string;
}): ReactNode {
  return (
    <p className="mk-version">
      {label(<bdi dir="ltr">{model}</bdi>, <bdi dir="ltr">{config}</bdi>)}
    </p>
  );
}

/** `match.disclaimer`: always visible near reasons; no close button by design. */
export function DisclaimerBlock({ children }: { children: ReactNode }): ReactNode {
  return (
    <aside className="mk-disclaimer" role="note">
      <span aria-hidden="true">ⓘ</span>
      <p>{children}</p>
    </aside>
  );
}

/* ---------- Readiness ---------- */

export type Readiness = 'ready' | 'near' | 'gap';
const READINESS_TONE = { ready: 'success', near: 'warning', gap: 'neutral' } as const;

export interface ReadinessIndicatorProps {
  state: Readiness;
  label: string;
  explanation: string;
  rule: string;
  ruleButtonLabel: string;
}

/** Badge + one line + the rule behind it on request (disclosure, keyboard accessible). */
export function ReadinessIndicator({
  state,
  label,
  explanation,
  rule,
  ruleButtonLabel,
}: ReadinessIndicatorProps): ReactNode {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mk-readiness">
      <StatusBadge label={label} tone={READINESS_TONE[state]} />
      <span className="mk-readiness__text">{explanation}</span>
      <button
        type="button"
        className="mk-link mk-readiness__rule-btn"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {ruleButtonLabel}
      </button>
      <p id={id} className="mk-readiness__rule" hidden={!open}>
        {rule}
      </p>
    </div>
  );
}

/* ---------- Classification ---------- */

export interface ClassificationAxis {
  key: string;
  label: string;
  value: string;
  origin: 'suggested' | 'confirmed';
}

export interface ClassificationCardProps {
  title: string;
  axes: ClassificationAxis[];
  originLabels: { suggested: string; confirmed: string };
  localization?: { label: string; note: string; source: string; date: string };
}

export function ClassificationCard({
  title,
  axes,
  originLabels,
  localization,
}: ClassificationCardProps): ReactNode {
  return (
    <section className="mk-card mk-class" aria-label={title}>
      <h3 className="mk-card__title">{title}</h3>
      <dl className="mk-class__axes">
        {axes.map((a) => (
          <div key={a.key} className="mk-class__axis">
            <dt>{a.label}</dt>
            <dd>
              <span>{a.value}</span>
              <span className={cx('mk-origin', `mk-origin--${a.origin}`)}>
                {originLabels[a.origin]}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {localization && (
        <p className="mk-class__loc">
          <StatusBadge label={localization.label} tone="brand" /> {localization.note} ·{' '}
          {localization.source} · <bdi>{localization.date}</bdi>
        </p>
      )}
    </section>
  );
}

/* ---------- Approved-by line and stage track ---------- */

/** «اعتمدها المختص {name}، {affiliation}، {date}». Affiliation comes from configuration (doc 19); not a certification badge. */
export function ApprovedByLine({ children }: { children: ReactNode }): ReactNode {
  return (
    <p className="mk-approved">
      <span aria-hidden="true">👤</span>
      <span>{children}</span>
    </p>
  );
}

export interface StageTrackProps {
  label: string;
  stages: string[];
  current: number;
}

/** Direction-aware track; past stages use the brand gradient (one of its three allowed uses). */
export function StageTrack({ label, stages, current }: StageTrackProps): ReactNode {
  return (
    <ol className="mk-stage" aria-label={label}>
      {stages.map((s, i) => (
        <li
          key={s}
          className={cx('mk-stage__item', i < current && 'is-past', i === current && 'is-current')}
          aria-current={i === current ? 'step' : undefined}
        >
          <span className="mk-stage__seg" aria-hidden="true" />
          <span className="mk-stage__label">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------- File upload ---------- */

export type UploadStage =
  'idle' | 'uploading' | 'scanning' | 'parsing' | 'extracting' | 'done' | 'error';

export interface FileUploadProps {
  label: string;
  chooseLabel: string;
  dropLabel: string;
  constraints: string;
  accept: string;
  stage: UploadStage;
  stageLabels: Record<Exclude<UploadStage, 'idle'>, string>;
  fileName?: string;
  error?: string;
  retryLabel: string;
  replaceLabel: string;
  onFile: (file: File) => void;
  onRetry: () => void;
}

/** Drop zone + button; staged progress (upload → scan → parse → extract); retry; replace. */
export function FileUpload(p: FileUploadProps): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const id = useId();
  const busy = ['uploading', 'scanning', 'parsing', 'extracting'].includes(p.stage);
  const pick = (files: FileList | null): void => {
    const f = files?.[0];
    if (f) p.onFile(f);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files);
  };
  return (
    <div className="mk-field">
      <span className="mk-field__label" id={`${id}-label`}>
        {p.label}
      </span>
      <div
        className={cx('mk-upload', over && 'is-over', p.stage === 'error' && 'is-error')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <input
          ref={input}
          type="file"
          accept={p.accept}
          hidden
          aria-labelledby={`${id}-label`}
          onChange={(e) => pick(e.target.files)}
        />
        {p.stage === 'idle' ? (
          <>
            <p className="mk-upload__drop">{p.dropLabel}</p>
            <button
              type="button"
              className="mk-btn mk-btn--secondary"
              onClick={() => input.current?.click()}
            >
              {p.chooseLabel}
            </button>
          </>
        ) : (
          <div
            className="mk-upload__status"
            role="status"
            aria-live="polite"
            aria-busy={busy || undefined}
          >
            {p.fileName && (
              <p className="mk-upload__file">
                <bdi>{p.fileName}</bdi>
              </p>
            )}
            <p>{p.stage === 'error' ? p.error : p.stageLabels[p.stage]}</p>
            {p.stage === 'error' && (
              <button
                type="button"
                className="mk-btn mk-btn--secondary mk-btn--sm"
                onClick={p.onRetry}
              >
                {p.retryLabel}
              </button>
            )}
            {(p.stage === 'done' || p.stage === 'error') && (
              <button
                type="button"
                className="mk-btn mk-btn--ghost mk-btn--sm"
                onClick={() => input.current?.click()}
              >
                {p.replaceLabel}
              </button>
            )}
          </div>
        )}
        <p className="mk-field__hint">{p.constraints}</p>
      </div>
    </div>
  );
}
