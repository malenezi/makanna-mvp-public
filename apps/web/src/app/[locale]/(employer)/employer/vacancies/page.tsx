import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button, EmptyState, StatusBadge, TextField } from '@makanna/ui';
import { load } from '../../../../../product/core-api';
import { readOutcome } from '../../../../../product/forms';
import { VACANCY_TONE } from '../../../../../product/tones';
import { nameOf, type VacancyListItem } from '../../../../../product/types';
import {
  IdemField,
  LoadFailed,
  OutcomeAlert,
  Section,
  fieldError,
  fmtDate,
} from '../../../../../product/ui';
import { createVacancy } from '../actions';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

const STATUSES = ['draft', 'published', 'paused', 'closed'] as const;

/** EM-04 vacancy list and the start of J-EM-2 (new vacancy). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const outcome = readOutcome(sp);
  const status = STATUSES.find((s) => s === sp.status);
  const t = await getTranslations('app');
  const res = await load<{ items: VacancyListItem[] }>(
    `/vacancies${status ? `?status=${status}` : ''}`,
  );
  const base = `/${locale}/employer/vacancies`;
  return (
    <>
      <h1 className="mk-page-title">{t('employer.vacancies.title')}</h1>
      <OutcomeAlert outcome={outcome} />
      <Section id="new" title={t('employer.vacancies.newTitle')}>
        <form action={createVacancy} className="mk-proto-inline">
          <input type="hidden" name="locale" value={locale} />
          <IdemField />
          <TextField
            label={t('employer.file.titleField')}
            hint={t('employer.vacancies.newHint')}
            name="title"
            required
            maxLength={200}
            error={fieldError(outcome, 'title', t('common.fieldInvalid'))}
          />
          <Button type="submit">{t('employer.vacancies.create')}</Button>
        </form>
      </Section>
      <nav aria-label={t('employer.vacancies.filter')}>
        <ul className="mk-proto-chips">
          <li>
            <a className="mk-chip" href={base} aria-current={!status ? 'page' : undefined}>
              {t('employer.vacancies.all')}
            </a>
          </li>
          {STATUSES.map((s) => (
            <li key={s}>
              <a
                className="mk-chip"
                href={`${base}?status=${s}`}
                aria-current={status === s ? 'page' : undefined}
              >
                {t(`codes.vacancyStatus.${s}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {'error' in res ? (
        <LoadFailed />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          title={t('employer.vacancies.empty')}
          body={t('employer.vacancies.emptyBody')}
        />
      ) : (
        <div className="mk-table-wrap">
          <table className="mk-table">
            <caption className="mk-sr-only">{t('employer.vacancies.title')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('employer.vacancies.colTitle')}</th>
                <th scope="col">{t('employer.vacancies.colOccupation')}</th>
                <th scope="col">{t('employer.vacancies.colStatus')}</th>
                <th scope="col">{t('employer.vacancies.colReady')}</th>
                <th scope="col">{t('employer.vacancies.colUpdated')}</th>
              </tr>
            </thead>
            <tbody>
              {await Promise.all(
                res.data.items.map(async (v) => (
                  <tr key={v.id}>
                    <td>
                      <a className="mk-link" href={`${base}/${v.id}`}>
                        {v.title}
                      </a>
                    </td>
                    <td>{v.occupation ? nameOf(v.occupation, locale) : '—'}</td>
                    <td>
                      <StatusBadge
                        label={t(`codes.vacancyStatus.${v.status}`)}
                        tone={VACANCY_TONE[v.status]}
                      />
                    </td>
                    <td>
                      {v.readyForMatching
                        ? t('employer.vacancies.ready')
                        : t('employer.vacancies.notReady')}
                    </td>
                    <td>{await fmtDate(v.updatedAt)}</td>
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
