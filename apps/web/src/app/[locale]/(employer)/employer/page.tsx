import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState, StatusBadge } from '@makanna/ui';
import { currentSession } from '../../../../auth/server';
import { load } from '../../../../product/core-api';
import { ESTABLISHMENT_TONE } from '../../../../product/tones';
import type { EstablishmentView, VacancyListItem } from '../../../../product/types';
import { LoadFailed, Section } from '../../../../product/ui';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

/** EM-03 establishment dashboard: activation status and the vacancy counts. */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('app');
  const shell = await getTranslations('shell');
  const s = await currentSession();
  if (!s?.establishmentId)
    return (
      <EmptyState title={t('employer.noEstablishment')} body={t('employer.noEstablishmentBody')} />
    );
  const [est, vacancies] = await Promise.all([
    load<EstablishmentView>(`/establishments/${s.establishmentId}`),
    load<{ items: VacancyListItem[] }>('/vacancies'),
  ]);
  if ('error' in est || 'error' in vacancies) return <LoadFailed />;
  const e = est.data;
  const items = vacancies.data.items;
  const count = (p: (v: VacancyListItem) => boolean) => items.filter(p).length;
  const kpis = [
    { key: 'draft', n: count((v) => v.status === 'draft') },
    { key: 'published', n: count((v) => v.status === 'published') },
    { key: 'paused', n: count((v) => v.status === 'paused') },
    { key: 'ready', n: count((v) => v.readyForMatching) },
  ];
  return (
    <>
      <h1 className="mk-page-title">{shell('employer.dashboard')}</h1>
      <p className="mk-lead">{t('employer.dashboardIntro')}</p>
      <Section
        id="establishment"
        title={locale === 'ar' ? e.nameAr : (e.nameEn ?? e.nameAr)}
        aside={
          <StatusBadge
            label={t(`codes.establishmentStatus.${e.status}`)}
            tone={ESTABLISHMENT_TONE[e.status]}
          />
        }
      >
        <p>{t(`employer.statusHelp.${e.status}`)}</p>
        <a href={`/${locale}/employer/establishment`} className="mk-link">
          {t('employer.openEstablishment')}
        </a>
      </Section>
      <Section id="vacancies" title={shell('employer.vacancies')}>
        <ul className="mk-proto-kpis" role="list">
          {kpis.map((k) => (
            <li key={k.key} className="mk-proto-kpi">
              <span className="mk-proto-kpi__value">
                <bdi>{k.n}</bdi>
              </span>
              <span className="mk-proto-kpi__label">{t(`employer.kpi.${k.key}`)}</span>
            </li>
          ))}
        </ul>
        <a href={`/${locale}/employer/vacancies`} className="mk-link">
          {t('employer.openVacancies')}
        </a>
      </Section>
    </>
  );
}
