'use client';
import { useState, type ReactNode } from 'react';
import {
  Button,
  DataTable,
  Dialog,
  DisclaimerBlock,
  EmptyState,
  EvidenceChip,
  InlineAlert,
  RadioGroup,
  ReasonCard,
  ScoreDisplay,
  StatusBadge,
  VersionStamp,
} from '@makanna/ui';
import { COPY } from './copy';
import {
  ALL_SKILL_LABELS,
  CANDIDATES,
  POOL,
  QUEUE,
  VACANCY,
  pick,
  type Candidate,
  type Loc,
} from './data';
import { useProto } from './store';
import { Link, usePaths } from './links';
import { approvedIds, fitBand } from './employer';

export function ReviewerScreen({ locale, path }: { locale: Loc; path: string[] }): ReactNode {
  const [first] = path;
  if (first === 'history') return <History locale={locale} />;
  if (first) return <Workspace locale={locale} />;
  return <Queue locale={locale} />;
}

function Queue({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s } = useProto();
  const rows = QUEUE.filter((q) => q.id !== 'v1' || s.vacancy === 'published');
  return (
    <>
      <h1 className="mk-page-title">{t.queueTitle}</h1>
      {s.vacancy !== 'published' && (
        <InlineAlert tone="info">
          {locale === 'ar'
            ? 'تظهر وظيفة «محاسب» هنا بعد أن تنشرها المنشأة. جرّب رحلة المنشأة أولًا.'
            : 'The "Accountant" vacancy appears here after the establishment publishes it. Try the establishment journey first.'}
        </InlineAlert>
      )}
      <DataTable
        caption={t.queueCaption}
        responsive
        rowKey={(r) => r.id}
        rows={rows}
        columns={[
          {
            key: 'title',
            header: t.colTitle,
            cell: (r) =>
              r.id === 'v1' ? (
                <Link href={p('review', r.id)}>{pick(r.title, locale)}</Link>
              ) : (
                pick(r.title, locale)
              ),
          },
          { key: 'est', header: t.colEstablishment, cell: (r) => pick(r.establishment, locale) },
          { key: 'n', header: t.colCandidates, numeric: true, cell: (r) => r.candidates },
          { key: 'due', header: t.colDue, cell: (r) => pick(r.due, locale) },
          {
            key: 'badge',
            header: t.colStatus,
            cell: (r) => (
              <StatusBadge
                label={r.badge === 'new' ? t.badgeNew : t.badgeUpdated}
                tone={r.badge === 'new' ? 'info' : 'warning'}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function scoreProps(c: Candidate, locale: Loc) {
  const t = COPY[locale];
  const band = fitBand(c.composite);
  return {
    composite: c.composite,
    compositeLabel: t.composite,
    components: t.components.map((label, i) => ({
      key: String(i),
      label,
      value: c.components[i]!,
    })),
    fit: { band, label: t.fit[band], caption: t.fit.caption },
  };
}

function Workspace({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { s, dispatch } = useProto();
  const [deciding, setDeciding] = useState<{ id: string; action: 'approve' | 'remove' } | null>(
    null,
  );
  const [reason, setReason] = useState<string>();
  const [evidence, setEvidence] = useState<Candidate | null>(null);
  const [adding, setAdding] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const all = [...CANDIDATES, ...POOL];
  const list = [...s.order, ...s.added].map((id) => all.find((c) => c.id === id)!);
  const approved = approvedIds(s);
  // R1 F-05: name undecided candidates before publishing (whether publishing with undecided
  // candidates is allowed stays a business decision; the prototype allows it and says so).
  const undecided = list.filter((c) => !s.decisions[c.id]).length;
  if (s.vacancy !== 'published')
    return <EmptyState title={t.queueTitle} body={t.shortlistEmptyBody} />;
  return (
    <>
      <h1 className="mk-page-title">{t.workspaceTitle(pick(VACANCY.title, locale))}</h1>
      <p className="mk-note">{t.filtersApplied}</p>
      <VersionStamp label={t.versions} model="ext-0.3.1" config="score-2026.12-a" />
      <DisclaimerBlock>{t.disclaimer}</DisclaimerBlock>
      {s.published && <InlineAlert tone="success" title={t.publishedNote} />}
      <ol className="mk-proto-ranked">
        {list.map((c, i) => {
          const d = s.decisions[c.id];
          return (
            <li key={c.id} className="mk-proto-candidate">
              <header className="mk-proto-candidate__head">
                <span className="mk-proto-rank" aria-label={`${t.rank} ${i + 1}`}>
                  <bdi>{i + 1}</bdi>
                </span>
                <span className="mk-proto-skill__name">
                  {c.initials} · {pick(c.city, locale)} · <bdi>{c.years}</bdi>{' '}
                  {locale === 'ar' ? 'سنوات' : 'years'}
                </span>
                {s.added.includes(c.id) && <StatusBadge label={t.addedFromPool} tone="brand" />}
                {d && (
                  <StatusBadge
                    label={`${d.action === 'approve' ? t.approved : t.removed}: ${d.reason}`}
                    tone={d.action === 'approve' ? 'success' : 'neutral'}
                  />
                )}
              </header>
              <ScoreDisplay audience="reviewer" {...scoreProps(c, locale)} />
              {c.reasons.slice(0, 3).map((r, k) => (
                <ReasonCard key={k} kind={r.kind} tag={pick(r.tag, locale)}>
                  {pick(r.text, locale)}
                </ReasonCard>
              ))}
              <div className="mk-actions">
                <EvidenceChip label={t.viewEvidence} onOpen={() => setEvidence(c)} />
                <Button size="sm" onClick={() => setDeciding({ id: c.id, action: 'approve' })}>
                  {t.approve}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setDeciding({ id: c.id, action: 'remove' })}
                >
                  {t.removeCandidate}
                </Button>
                {s.order.includes(c.id) && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={i === 0}
                      aria-label={`${t.moveUp}: ${c.initials}`}
                      onClick={() => dispatch({ type: 'move', id: c.id, by: -1 })}
                    >
                      {t.moveUp}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={i === s.order.length - 1}
                      aria-label={`${t.moveDown}: ${c.initials}`}
                      onClick={() => dispatch({ type: 'move', id: c.id, by: 1 })}
                    >
                      {t.moveDown}
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mk-actions">
        <Button
          variant="secondary"
          onClick={() => setAdding(true)}
          disabled={s.added.length === POOL.length}
        >
          {t.addCandidate}
        </Button>
        <Button onClick={() => setPublishing(true)}>{t.publishShortlist}</Button>
      </div>

      <Dialog
        open={deciding !== null}
        onClose={() => setDeciding(null)}
        title={deciding?.action === 'remove' ? t.removeCandidate : t.approve}
        closeLabel={t.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeciding(null)}>
              {t.cancel}
            </Button>
            <Button
              disabled={!reason}
              onClick={() => {
                if (deciding && reason)
                  dispatch({
                    type: 'decide',
                    id: deciding.id,
                    decision: { action: deciding.action, reason },
                  });
                setDeciding(null);
                setReason(undefined);
              }}
            >
              {t.confirm}
            </Button>
          </>
        }
      >
        <RadioGroup
          legend={t.reasonCode}
          name="reason"
          value={reason ?? ''}
          onChange={setReason}
          options={t.reasonCodes.map((r) => ({ value: r, label: r }))}
        />
        {!reason && <p className="mk-note">{t.reasonRequired}</p>}
      </Dialog>

      <Dialog
        open={evidence !== null}
        onClose={() => setEvidence(null)}
        title={t.evidenceTitle}
        closeLabel={t.close}
        variant="drawer"
      >
        {evidence && (
          <div className="mk-proto-stack">
            <h3 className="mk-proto-h2">{t.matchedSkills}</h3>
            <ul className="mk-proto-chips">
              {evidence.matched.map((id) => (
                <li key={id}>
                  <StatusBadge label={pick(ALL_SKILL_LABELS[id]!, locale)} tone="success" />
                </li>
              ))}
            </ul>
            <h3 className="mk-proto-h2">{t.missingSkills}</h3>
            <ul className="mk-proto-chips">
              {evidence.missing.map((id) => (
                <li key={id}>
                  <StatusBadge label={pick(ALL_SKILL_LABELS[id]!, locale)} tone="warning" />
                </li>
              ))}
            </ul>
            {evidence.reasons
              .filter((r) => r.evidence)
              .map((r, k) => (
                <blockquote key={k} className="mk-proto-quote">
                  {pick(r.evidence!, locale)}
                </blockquote>
              ))}
          </div>
        )}
      </Dialog>

      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title={t.addTitle}
        description={t.addHint}
        closeLabel={t.close}
      >
        <ul className="mk-proto-list">
          {POOL.filter((c) => !s.added.includes(c.id)).map((c) => (
            <li key={c.id} className="mk-proto-row">
              <span>
                {c.initials} · {pick(c.city, locale)}
              </span>
              <Button
                size="sm"
                onClick={() => {
                  dispatch({ type: 'set', patch: { added: [...s.added, c.id] } });
                  setAdding(false);
                }}
              >
                {t.add}
              </Button>
            </li>
          ))}
        </ul>
      </Dialog>

      <Dialog
        open={publishing}
        onClose={() => setPublishing(false)}
        title={t.publishTitle}
        description={
          approved.length
            ? [t.publishBody(approved.length), undecided ? t.publishUndecided(undecided) : '']
                .filter(Boolean)
                .join(' ')
            : t.publishNone
        }
        closeLabel={t.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPublishing(false)}>
              {t.cancel}
            </Button>
            <Button
              disabled={approved.length === 0}
              onClick={() => {
                dispatch({
                  type: 'set',
                  patch: {
                    published: true,
                    status:
                      approved.includes('c1') && s.status === 'matched'
                        ? 'approved_shared'
                        : s.status,
                  },
                });
                setPublishing(false);
              }}
            >
              {t.publishShortlist}
            </Button>
          </>
        }
      />
    </>
  );
}

function History({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { s } = useProto();
  const all = [...CANDIDATES, ...POOL];
  const rows = Object.entries(s.decisions).map(([id, d]) => ({
    id,
    d,
    c: all.find((x) => x.id === id)!,
  }));
  return (
    <>
      <h1 className="mk-page-title">{t.reviewerNav.history}</h1>
      {rows.length ? (
        <DataTable
          caption={t.reviewerNav.history}
          responsive
          rowKey={(r) => r.id}
          rows={rows}
          columns={[
            {
              key: 'c',
              header: t.colTitle,
              cell: (r) => `${r.c.initials} · ${pick(VACANCY.title, locale)}`,
            },
            {
              key: 'a',
              header: t.colStatus,
              cell: (r) => (r.d.action === 'approve' ? t.approved : t.removed),
            },
            { key: 'r', header: t.reasonCode, cell: (r) => r.d.reason },
          ]}
        />
      ) : (
        <EmptyState title={t.historyEmpty} />
      )}
    </>
  );
}
