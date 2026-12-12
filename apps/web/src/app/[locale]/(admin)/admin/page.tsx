import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState, StatusBadge } from '@makanna/ui';
import { load } from '../../../../product/core-api';
import { LoadFailed, fmtDate } from '../../../../product/ui';

export const dynamic = 'force-dynamic';

interface RunSummary {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  completedAt: string;
  scored: number;
  scoringConfigVersion: string;
  provisionalConfig: boolean;
}

/** Read-only list of scored match runs for platform administrators (D-25; queue screens in MS-4). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('app.admin');
  const res = await load<{ runs: RunSummary[] }>('/admin/match-runs');
  return (
    <>
      <h1 className="mk-page-title">{t('title')}</h1>
      <p className="mk-note">{t('intro')}</p>
      {'error' in res ? (
        <LoadFailed />
      ) : res.data.runs.length === 0 ? (
        <EmptyState title={t('empty')} body={t('emptyBody')} />
      ) : (
        <div className="mk-table-wrap">
          <table className="mk-table">
            <caption className="mk-sr-only">{t('title')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('colVacancy')}</th>
                <th scope="col">{t('colCompleted')}</th>
                <th scope="col">{t('colScored')}</th>
                <th scope="col">{t('colConfig')}</th>
              </tr>
            </thead>
            <tbody>
              {await Promise.all(
                res.data.runs.map(async (r) => (
                  <tr key={r.id}>
                    <td>
                      <a className="mk-link" href={`/${locale}/admin/match-runs/${r.id}`}>
                        {r.vacancyTitle}
                      </a>
                    </td>
                    <td>{await fmtDate(r.completedAt)}</td>
                    <td>
                      <bdi dir="ltr">{r.scored}</bdi>
                    </td>
                    <td>
                      <bdi dir="ltr">{r.scoringConfigVersion}</bdi>{' '}
                      {r.provisionalConfig && (
                        <StatusBadge label={t('provisional')} tone="warning" />
                      )}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
