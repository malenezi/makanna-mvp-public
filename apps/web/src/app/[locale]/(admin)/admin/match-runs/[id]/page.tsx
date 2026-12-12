import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  Breadcrumbs,
  DisclaimerBlock,
  EmptyState,
  InlineAlert,
  ReasonCard,
  type ReasonKind,
  ScoreDisplay,
  StatusBadge,
} from '@makanna/ui';
import { load } from '../../../../../../product/core-api';
import { LoadFailed, fmtDate } from '../../../../../../product/ui';

export const dynamic = 'force-dynamic';

const COMPONENTS = [
  'requiredCoverage',
  'preferredCoverage',
  'semanticSimilarity',
  'experienceRelevance',
  'qualificationsLanguages',
] as const;
const FILTERS = ['location', 'experience', 'qualification'] as const;

interface RankedList {
  run: {
    id: string;
    vacancyTitle: string;
    completedAt: string;
    poolSize: number | null;
    recalled: number | null;
    scored: number | null;
    provisionalConfig: boolean;
    versions: {
      scoringConfig: string;
      scorer: string | null;
      explanations: string | null;
      embeddingModel: string | null;
    };
  };
  results: {
    candidateRef: string;
    rank: number;
    composite: number;
    components: Record<string, number | null>;
    reasons: { code: string; text: { ar: string; en: string } }[];
    belowThreshold: boolean;
    filters: Record<string, unknown>;
  }[];
  notShown?: number;
}

/** Positive, gap or neutral, from the reason code (the text itself comes from the grounded templates). */
function kindOf(code: string): ReasonKind {
  if (/_GAPS$|_BELOW$|_FLAG$/.test(code)) return 'missing';
  if (/_MATCHED$|_MET$|_NO_GAPS$|_RELATED$/.test(code)) return 'positive';
  return 'neutral';
}

/**
 * Read-only ranked list of one match run (D-25, C4.2, BR-02, BR-03, BR-07). Candidates appear under the
 * run's pseudonymous reference only; the order is the deterministic composite score; eligibility checks
 * are flags for the reviewer. Every read is audited by the core API.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<ReactNode> {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('app.admin');
  const shell = await getTranslations('shell');
  const res = await load<RankedList>(`/admin/match-runs/${encodeURIComponent(id)}`);
  if ('error' in res && res.status === 404) notFound();
  if ('error' in res) return <LoadFailed />;
  const { run, results, notShown = 0 } = res.data;
  const lang = locale === 'ar' ? 'ar' : 'en';

  return (
    <>
      <Breadcrumbs
        label={shell('crumbs')}
        items={[
          { label: shell('admin.rankedLists'), href: `/${locale}/admin` },
          { label: run.vacancyTitle },
        ]}
      />
      <h1 className="mk-page-title">{t('listTitle', { title: run.vacancyTitle })}</h1>
      <DisclaimerBlock>{t('disclaimer')}</DisclaimerBlock>
      {run.provisionalConfig && (
        <InlineAlert tone="warning" title={t('provisional')}>
          {t('provisionalBody')}
        </InlineAlert>
      )}
      <p className="mk-note" data-testid="run-summary">
        {t('summary', {
          pool: String(run.poolSize ?? '—'),
          recalled: String(run.recalled ?? '—'),
          scored: String(run.scored ?? '—'),
        })}{' '}
        {await fmtDate(run.completedAt)}
      </p>
      <p className="mk-note">{t('notShown', { count: notShown })}</p>
      <dl className="mk-facts" aria-label={t('versions')}>
        <dt>{t('versionConfig')}</dt>
        <dd>
          <bdi dir="ltr">{run.versions.scoringConfig}</bdi>
        </dd>
        <dt>{t('versionScorer')}</dt>
        <dd>
          <bdi dir="ltr">{run.versions.scorer ?? '—'}</bdi>
        </dd>
        <dt>{t('versionExplanations')}</dt>
        <dd>
          <bdi dir="ltr">{run.versions.explanations ?? '—'}</bdi>
        </dd>
        <dt>{t('versionEmbedding')}</dt>
        <dd>
          <bdi dir="ltr">{run.versions.embeddingModel ?? '—'}</bdi>
        </dd>
      </dl>

      {results.length === 0 ? (
        <EmptyState title={t('empty')} body={t('emptyBody')} />
      ) : (
        <ol className="mk-proto-stack" data-testid="ranked-list">
          {results.map((r) => (
            <li key={r.candidateRef} className="mk-card" data-testid="ranked-item">
              <h2 className="mk-proto-h2">
                {t('rank')} <bdi dir="ltr">{r.rank}</bdi> · {t('candidate')}{' '}
                <bdi dir="ltr">{r.candidateRef}</bdi>
              </h2>
              <ScoreDisplay
                audience="reviewer"
                composite={r.composite}
                compositeLabel={t('composite')}
                components={COMPONENTS.map((k) => ({
                  key: k,
                  label: t(`components.${k}`),
                  value: r.components[k] ?? 0,
                }))}
                fit={{ band: 'moderate', label: '', caption: '' }}
              />
              {r.belowThreshold && <p className="mk-note">{t('belowThreshold')}</p>}
              <h3 className="mk-proto-h2">{t('reasons')}</h3>
              {r.reasons.map((x, i) => (
                <ReasonCard key={i} kind={kindOf(x.code)} tag={t(`reasonTag.${kindOf(x.code)}`)}>
                  {x.text[lang]}
                </ReasonCard>
              ))}
              <h3 className="mk-proto-h2">{t('checks')}</h3>
              <ul className="mk-proto-chips">
                {FILTERS.map((f) => (
                  <li key={f}>
                    {t(`filters.${f}`)}:{' '}
                    <StatusBadge
                      label={r.filters[f] === false ? t('checkFlag') : t('checkMet')}
                      tone={r.filters[f] === false ? 'warning' : 'success'}
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      <p className="mk-note">{t('audited')}</p>
    </>
  );
}
