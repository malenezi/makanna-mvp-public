import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button, EmptyState, InlineAlert, StatusBadge, TextField } from '@makanna/ui';
import { currentSession } from '../../../../../auth/server';
import { load } from '../../../../../product/core-api';
import { readOutcome } from '../../../../../product/forms';
import type { EstablishmentView, Named } from '../../../../../product/types';
import { nameOf } from '../../../../../product/types';
import {
  IdemField,
  LoadFailed,
  OutcomeAlert,
  SelectField,
  Section,
  fieldError,
  fmtDate,
} from '../../../../../product/ui';
import { ESTABLISHMENT_TONE } from '../../../../../product/tones';
import { saveEstablishment, submitEstablishment } from '../actions';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

/** EM-01 registration and EM-02 activation status (J-EM-1 steps 3–4, C3.1, BR-06). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const outcome = readOutcome(await searchParams);
  const t = await getTranslations('app');
  const s = await currentSession();
  if (!s?.establishmentId)
    return (
      <EmptyState title={t('employer.noEstablishment')} body={t('employer.noEstablishmentBody')} />
    );
  const [est, settings, activities] = await Promise.all([
    load<EstablishmentView>(`/establishments/${s.establishmentId}`),
    load<{ sizeBands: string[] }>('/establishments/settings'),
    load<{ items: Named[] }>('/reference/economic-activities?limit=50'),
  ]);
  if ('error' in est || 'error' in settings) return <LoadFailed />;
  const e = est.data;
  const delegate = s.roles.includes('employer_delegate');
  const editable = delegate && (e.status === 'draft' || e.status === 'rejected');
  const invalid = (f: string) => fieldError(outcome, f, t('common.fieldInvalid'));
  const activityOptions = 'data' in activities ? activities.data.items : [];

  return (
    <>
      <h1 className="mk-page-title">{t('employer.establishment.title')}</h1>
      <OutcomeAlert outcome={outcome} />
      <Section
        id="status"
        title={t('common.status')}
        aside={
          <StatusBadge
            label={t(`codes.establishmentStatus.${e.status}`)}
            tone={ESTABLISHMENT_TONE[e.status]}
          />
        }
      >
        <p data-testid="establishment-status-help">{t(`employer.statusHelp.${e.status}`)}</p>
        {e.statusReason && (e.status === 'rejected' || e.status === 'suspended') && (
          <InlineAlert tone="warning" title={t('employer.establishment.reason')}>
            {e.statusReason}
          </InlineAlert>
        )}
        <dl className="mk-facts">
          {e.submittedAt && (
            <div>
              <dt>{t('employer.establishment.submittedAt')}</dt>
              <dd>{await fmtDate(e.submittedAt)}</dd>
            </div>
          )}
          {e.activatedAt && (
            <div>
              <dt>{t('employer.establishment.activatedAt')}</dt>
              <dd>{await fmtDate(e.activatedAt)}</dd>
            </div>
          )}
        </dl>
      </Section>

      <Section id="registration" title={t('employer.establishment.title')}>
        {!delegate && <p className="mk-note">{t('employer.establishment.readOnly')}</p>}
        {delegate && e.status === 'pending' && (
          <p className="mk-note">{t('employer.establishment.lockedPending')}</p>
        )}
        <form action={saveEstablishment} className="mk-proto-stack" noValidate={false}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={e.id} />
          <fieldset disabled={!editable} className="mk-fieldset">
            <div className="mk-form-grid">
              <TextField
                label={t('employer.establishment.nameAr')}
                name="nameAr"
                defaultValue={e.nameAr}
                required
                maxLength={200}
                error={invalid('nameAr')}
              />
              <TextField
                label={t('employer.establishment.nameEn')}
                name="nameEn"
                defaultValue={e.nameEn ?? ''}
                maxLength={200}
                lang="en"
                dir="ltr"
                error={invalid('nameEn')}
              />
              <TextField
                label={t('employer.establishment.crNumber')}
                hint={t('employer.establishment.crHint')}
                name="crNumber"
                defaultValue={e.crNumber ?? ''}
                inputMode="numeric"
                pattern="[0-9٠-٩]{10}"
                ltr
                error={invalid('crNumber')}
              />
              <SelectField
                label={t('employer.establishment.economicActivity')}
                name="economicActivityCode"
                defaultValue={e.economicActivityCode ?? ''}
                emptyLabel={t('common.none')}
                options={activityOptions.map((a) => ({ value: a.code, label: nameOf(a, locale) }))}
                error={invalid('economicActivityCode')}
              />
              <SelectField
                label={t('employer.establishment.sizeBand')}
                name="sizeBand"
                defaultValue={e.sizeBand ?? ''}
                emptyLabel={t('common.none')}
                options={settings.data.sizeBands.map((b) => ({
                  value: b,
                  label: t.has(`codes.sizeBand.${b}`) ? t(`codes.sizeBand.${b}`) : b,
                }))}
                error={invalid('sizeBand')}
              />
              <TextField
                label={t('employer.establishment.city')}
                name="city"
                defaultValue={e.city ?? ''}
                maxLength={100}
                error={invalid('city')}
              />
              <TextField
                label={t('employer.establishment.contactName')}
                name="contactName"
                defaultValue={e.contactName ?? ''}
                maxLength={200}
                error={invalid('contactName')}
              />
              <TextField
                label={t('employer.establishment.contactEmail')}
                name="contactEmail"
                type="email"
                defaultValue={e.contactEmail ?? ''}
                ltr
                error={invalid('contactEmail')}
              />
            </div>
          </fieldset>
          {editable && (
            <div className="mk-actions">
              <Button type="submit">{t('common.save')}</Button>
            </div>
          )}
        </form>
        {editable && (
          <form action={submitEstablishment}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={e.id} />
            <IdemField />
            <Button type="submit" variant="secondary">
              {t('employer.establishment.submit')}
            </Button>
          </form>
        )}
      </Section>
    </>
  );
}
