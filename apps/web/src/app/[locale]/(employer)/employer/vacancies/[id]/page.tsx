import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs, Button, InlineAlert, StatusBadge, TextField } from '@makanna/ui';
import { currentSession } from '../../../../../../auth/server';
import { load } from '../../../../../../product/core-api';
import { readOutcome } from '../../../../../../product/forms';
import { VACANCY_TONE } from '../../../../../../product/tones';
import {
  nameOf,
  type ReferenceItem,
  type VacancyFile,
  type VacancySettings,
} from '../../../../../../product/types';
import {
  IdemField,
  LoadFailed,
  OutcomeAlert,
  SelectField,
  Section,
  TextAreaField,
  fieldError,
  fmtDate,
  fmtDateTime,
} from '../../../../../../product/ui';
import {
  addVacancySkill,
  chooseOccupation,
  confirmVacancy,
  removeVacancySkill,
  saveVacancyDetails,
  toggleVacancySkill,
  transitionVacancy,
} from '../../actions';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

const GAP_TARGET: Record<string, string> = {
  establishment_not_active: '',
  fields_incomplete: '#details',
  occupation_missing: '#classification',
  required_skill_missing: '#skills',
  not_confirmed: '#confirm',
  not_published: '#confirm',
};
const FIELD_LABEL: Record<string, string> = {
  title: 'titleField',
  description: 'description',
  city: 'city',
  contractType: 'contractType',
  experienceMin: 'experienceMin',
};

/**
 * The vacancy file (EM-05 details, EM-06 classification card and skills, EM-07 readiness and lifecycle):
 * the employer's one place for a vacancy (doc 17 §5.1, J-EM-2). Every rule is enforced by the core API;
 * this page explains the state it returns.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const outcome = readOutcome(sp);
  const q = (k: string) =>
    typeof sp[k] === 'string' ? (sp[k] as string).trim().slice(0, 100) : '';
  const occQuery = q('occ');
  const skillQuery = q('skill');
  const t = await getTranslations('app');
  const f = await getTranslations('app.employer.file');
  const shell = await getTranslations('shell');
  const [file, settings, occ, skills, matching] = await Promise.all([
    load<VacancyFile>(`/vacancies/${id}`),
    load<VacancySettings>('/vacancies/settings'),
    occQuery.length >= 2
      ? load<{ items: ReferenceItem[] }>(
          `/reference/occupations?q=${encodeURIComponent(occQuery)}&limit=8`,
        )
      : null,
    skillQuery.length >= 2
      ? load<{ items: ReferenceItem[] }>(
          `/reference/skills?q=${encodeURIComponent(skillQuery)}&limit=8`,
        )
      : null,
    // Status only (BR-01): no count, score or candidate before a reviewer approves.
    load<{
      status: 'not_run' | 'running' | 'awaiting_review' | 'failed';
      updatedAt: string | null;
    }>(`/vacancies/${id}/matching`),
  ]);
  if ('error' in file && file.status === 404) notFound();
  if ('error' in file || 'error' in settings) return <LoadFailed />;
  const v = file.data;
  const cfg = settings.data;
  const session = await currentSession();
  const canPublish = !!session?.roles.some((r) => r === 'employer_delegate' || r === 'employer_hr');
  const closed = v.status === 'closed';
  const invalid = (k: string) => fieldError(outcome, k, t('common.fieldInvalid'));
  const label = (group: string, code: string | null) =>
    code
      ? t.has(`codes.${group}.${code}`)
        ? t(`codes.${group}.${code}`)
        : code
      : t('common.none');
  const page = `/${locale}/employer/vacancies/${id}`;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={v.id} />
    </>
  );
  const blocking = v.readiness.gaps.filter((g) => g !== 'not_published');
  const confirmed = v.confirmedAt !== null;
  const loc = v.classification.localization;

  return (
    <>
      <Breadcrumbs
        label={shell('crumbs')}
        items={[
          { label: shell('employer.vacancies'), href: `/${locale}/employer/vacancies` },
          { label: v.title },
        ]}
      />
      <div className="mk-proto-head">
        <h1 className="mk-page-title">{v.title}</h1>
        <StatusBadge label={t(`codes.vacancyStatus.${v.status}`)} tone={VACANCY_TONE[v.status]} />
      </div>
      <OutcomeAlert outcome={outcome} />

      {/* EM-07 readiness (C3.5, BR-06): what is missing and where to fix it. */}
      <Section
        id="readiness"
        title={f('readiness')}
        aside={
          <StatusBadge
            label={v.readiness.readyForMatching ? f('readyBadge') : f('notReadyBadge')}
            tone={v.readiness.readyForMatching ? 'success' : 'neutral'}
          />
        }
      >
        {v.readiness.readyForMatching ? (
          <p>{f('readyBody')}</p>
        ) : (
          <ul className="mk-proto-list" data-testid="readiness-gaps">
            {v.readiness.gaps.map((g) => (
              <li key={g} className="mk-proto-row">
                <div>
                  {GAP_TARGET[g] ? (
                    <a className="mk-link" href={GAP_TARGET[g]}>
                      {f(`gaps.${g}`)}
                    </a>
                  ) : (
                    f(`gaps.${g}`)
                  )}
                  {g === 'fields_incomplete' && (
                    <span>
                      {' '}
                      {v.readiness.fieldsMissing
                        .map((k) => (FIELD_LABEL[k] ? f(FIELD_LABEL[k]) : k))
                        .join(locale === 'ar' ? '، ' : ', ')}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* EM-05 details */}
      <Section id="details" title={f('details')}>
        {closed && <p className="mk-note">{f('closedNote')}</p>}
        <form action={saveVacancyDetails} className="mk-proto-stack">
          {hidden}
          <fieldset disabled={closed} className="mk-fieldset">
            <div className="mk-form-grid">
              <TextField
                label={f('titleField')}
                name="title"
                defaultValue={v.title}
                required
                maxLength={200}
                error={invalid('title')}
              />
              <TextField
                label={f('city')}
                name="city"
                defaultValue={v.city ?? ''}
                maxLength={100}
                error={invalid('city')}
              />
            </div>
            <TextAreaField
              label={f('description')}
              hint={f('descriptionHint', { min: cfg.descriptionMinLength })}
              name="description"
              defaultValue={v.description}
              maxLength={20000}
              error={invalid('description')}
            />
            <div className="mk-form-grid">
              <SelectField
                label={f('contractType')}
                name="contractType"
                defaultValue={v.contractType ?? ''}
                emptyLabel={t('common.none')}
                options={cfg.contractTypes.map((c) => ({
                  value: c,
                  label: label('contractType', c),
                }))}
                error={invalid('contractType')}
              />
              <SelectField
                label={f('qualificationLevel')}
                name="qualificationLevel"
                defaultValue={v.qualificationLevel ?? ''}
                emptyLabel={t('common.none')}
                options={cfg.qualificationLevels.map((c) => ({
                  value: c,
                  label: label('qualificationLevel', c),
                }))}
                error={invalid('qualificationLevel')}
              />
              <TextField
                label={f('experienceMin')}
                name="experienceMin"
                type="number"
                min={0}
                max={50}
                ltr
                defaultValue={v.experienceMin ?? ''}
                error={invalid('experienceMin')}
              />
              <TextField
                label={f('experienceMax')}
                name="experienceMax"
                type="number"
                min={0}
                max={50}
                ltr
                defaultValue={v.experienceMax ?? ''}
                error={invalid('experienceMax')}
              />
              <TextField
                label={f('qualificationField')}
                name="qualificationField"
                defaultValue={v.qualificationField ?? ''}
                maxLength={200}
                error={invalid('qualificationField')}
              />
              {['ar', 'en'].map((code) => (
                <SelectField
                  key={code}
                  label={f('languageLevelFor', { language: t(`codes.language.${code}`) })}
                  name={`lang_${code}`}
                  defaultValue={v.languages.find((l) => l.code === code)?.level ?? ''}
                  emptyLabel={t('common.none')}
                  options={cfg.languageLevels.map((c) => ({
                    value: c,
                    label: label('languageLevel', c),
                  }))}
                />
              ))}
            </div>
          </fieldset>
          <p className="mk-note">{f('reconfirmNote')}</p>
          {!closed && (
            <div className="mk-actions">
              <Button type="submit">{t('common.save')}</Button>
            </div>
          )}
        </form>
      </Section>

      {/* EM-06 classification card */}
      <Section id="classification" title={f('classification')}>
        <p className="mk-note">{f('manualNote')}</p>
        <dl className="mk-facts">
          <div>
            <dt>{f('occupation')}</dt>
            <dd data-testid="occupation">
              {v.classification.occupation ? (
                <>
                  {nameOf(v.classification.occupation, locale)}{' '}
                  <span className={`mk-origin mk-origin--${confirmed ? 'confirmed' : 'suggested'}`}>
                    {f(`origin.${confirmed ? 'confirmed' : 'suggested'}`)}
                  </span>
                </>
              ) : (
                t('common.none')
              )}
            </dd>
          </div>
          <div>
            <dt>{f('jobFamily')}</dt>
            <dd>
              {v.classification.jobFamily
                ? nameOf(v.classification.jobFamily, locale)
                : t('common.none')}
            </dd>
          </div>
          <div>
            <dt>{f('level')}</dt>
            <dd title={f('levelHint')}>{label('level', v.classification.level)}</dd>
          </div>
          {v.classification.taxonomyVersion && (
            <div>
              <dt>{f('taxonomy')}</dt>
              <dd>
                <bdi dir="ltr">{v.classification.taxonomyVersion}</bdi>
              </dd>
            </div>
          )}
        </dl>
        {loc && (
          <InlineAlert tone="info" title={f('localization')}>
            <p>
              {loc.ratioPercent !== null && (
                <>
                  {f('localizationRatio')} <bdi dir="ltr">{loc.ratioPercent}%</bdi>
                  {'. '}
                </>
              )}
              {f('localizationNote')}
            </p>
            <p>
              {f('localizationSource')}: {loc.source} · {f('localizationDate')}:{' '}
              {await fmtDate(loc.sourceUpdated ?? loc.effectiveDate)}
            </p>
          </InlineAlert>
        )}
        {!closed && (
          <>
            <form
              method="get"
              action={`${page}#classification`}
              className="mk-proto-inline"
              role="search"
            >
              {skillQuery && <input type="hidden" name="skill" value={skillQuery} />}
              <TextField
                label={f('occupationSearch')}
                hint={f('occupationSearchHint')}
                name="occ"
                type="search"
                defaultValue={occQuery}
                minLength={2}
                maxLength={100}
              />
              <Button type="submit" variant="secondary">
                {t('common.search')}
              </Button>
            </form>
            {occ &&
              ('error' in occ ? (
                <LoadFailed />
              ) : occ.data.items.length === 0 ? (
                <p className="mk-note">{t('common.noResults')}</p>
              ) : (
                <ul className="mk-proto-list" aria-label={f('occupationSearch')}>
                  {occ.data.items.map((o) => (
                    <li key={o.code} className="mk-proto-row">
                      <div>
                        <p className="mk-proto-skill__name">{nameOf(o, locale)}</p>
                        <p className="mk-note">
                          <bdi dir="ltr">{o.code}</bdi>
                        </p>
                      </div>
                      <form action={chooseOccupation}>
                        {hidden}
                        <input type="hidden" name="code" value={o.code} />
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          aria-label={`${t('common.choose')}: ${nameOf(o, locale)}`}
                        >
                          {t('common.choose')}
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              ))}
          </>
        )}
      </Section>

      {/* EM-06 skills with importance; only confirmed skills are matched (BR-06). */}
      <Section id="skills" title={f('skills')}>
        {v.skills.length === 0 ? (
          <p className="mk-note">{f('skillsEmpty')}</p>
        ) : (
          <ul className="mk-proto-list" data-testid="vacancy-skills">
            {v.skills.map((s) => (
              <li key={s.code} className="mk-proto-skill">
                <div>
                  <p className="mk-proto-skill__name">{nameOf(s, locale)}</p>
                  <p className="mk-note">
                    {t(`codes.importance.${s.importance}`)} · {label('skillSource', s.source)}
                  </p>
                </div>
                {!closed && (
                  <>
                    <form action={toggleVacancySkill}>
                      {hidden}
                      <input type="hidden" name="code" value={s.code} />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        aria-label={`${s.importance === 'required' ? f('makePreferred') : f('makeRequired')}: ${nameOf(s, locale)}`}
                      >
                        {s.importance === 'required' ? f('makePreferred') : f('makeRequired')}
                      </Button>
                    </form>
                    <form action={removeVacancySkill}>
                      {hidden}
                      <input type="hidden" name="code" value={s.code} />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        aria-label={`${t('common.remove')}: ${nameOf(s, locale)}`}
                      >
                        {t('common.remove')}
                      </Button>
                    </form>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {!closed && (
          <>
            <form method="get" action={`${page}#skills`} className="mk-proto-inline" role="search">
              {occQuery && <input type="hidden" name="occ" value={occQuery} />}
              <TextField
                label={f('skillSearch')}
                hint={t('common.searchHint')}
                name="skill"
                type="search"
                defaultValue={skillQuery}
                minLength={2}
                maxLength={100}
              />
              <Button type="submit" variant="secondary">
                {t('common.search')}
              </Button>
            </form>
            {skills &&
              ('error' in skills ? (
                <LoadFailed />
              ) : skills.data.items.length === 0 ? (
                <p className="mk-note">{t('common.noResults')}</p>
              ) : (
                <ul className="mk-proto-list" aria-label={f('skillSearch')}>
                  {skills.data.items
                    .filter((r) => !v.skills.some((s) => s.code === r.code))
                    .map((r) => (
                      <li key={r.code} className="mk-proto-row">
                        <div>
                          <p className="mk-proto-skill__name">{nameOf(r, locale)}</p>
                        </div>
                        {(['required', 'preferred'] as const).map((imp) => (
                          <form key={imp} action={addVacancySkill}>
                            {hidden}
                            <input type="hidden" name="code" value={r.code} />
                            <input type="hidden" name="importance" value={imp} />
                            <Button
                              type="submit"
                              size="sm"
                              variant="secondary"
                              aria-label={`${imp === 'required' ? f('addRequired') : f('addPreferred')}: ${nameOf(r, locale)}`}
                            >
                              {imp === 'required' ? f('addRequired') : f('addPreferred')}
                            </Button>
                          </form>
                        ))}
                      </li>
                    ))}
                </ul>
              ))}
          </>
        )}
      </Section>

      {/* C4.1 matching status for the employer: whether it ran and that it waits for review (BR-01). */}
      {'data' in matching && v.status !== 'draft' && (
        <Section id="matching" title={f('matching.title')}>
          <p data-testid="matching-status">{f(`matching.${matching.data.status}`)}</p>
          {matching.data.updatedAt && (
            <p className="mk-note">
              {f('matching.updated')}: {await fmtDate(matching.data.updatedAt)}
            </p>
          )}
        </Section>
      )}

      {/* C3.5 confirmation, then the lifecycle (C3.3, BR-06) */}
      <Section id="confirm" title={f('confirmSection')}>
        <p data-testid="confirmation">
          {confirmed ? f('confirmedAt', { date: await fmtDate(v.confirmedAt) }) : f('notConfirmed')}
        </p>
        <p className="mk-note">{f('confirmHelp')}</p>
        {!closed && (
          <div className="mk-actions">
            {!confirmed && (
              <form action={confirmVacancy}>
                {hidden}
                <IdemField />
                <Button type="submit" variant="secondary">
                  {f('confirm')}
                </Button>
              </form>
            )}
            {canPublish && v.status === 'draft' && (
              <form action={transitionVacancy}>
                {hidden}
                <IdemField />
                <input type="hidden" name="action" value="publish" />
                <Button
                  type="submit"
                  disabled={blocking.length > 0}
                  aria-describedby={blocking.length ? 'publish-blocked' : undefined}
                >
                  {f('publish')}
                </Button>
              </form>
            )}
            {canPublish && v.status === 'paused' && (
              <form action={transitionVacancy}>
                {hidden}
                <IdemField />
                <input type="hidden" name="action" value="resume" />
                <Button type="submit" disabled={blocking.length > 0}>
                  {f('resume')}
                </Button>
              </form>
            )}
            {canPublish && v.status === 'published' && (
              <form action={transitionVacancy}>
                {hidden}
                <IdemField />
                <input type="hidden" name="action" value="pause" />
                <Button type="submit" variant="secondary">
                  {f('pause')}
                </Button>
              </form>
            )}
          </div>
        )}
        {blocking.length > 0 && (v.status === 'draft' || v.status === 'paused') && (
          <p id="publish-blocked" className="mk-note">
            {f('publishBlocked')}
          </p>
        )}
        {canPublish && (v.status === 'published' || v.status === 'paused') && (
          <details className="mk-details">
            <summary>{f('close')}</summary>
            <form action={transitionVacancy} className="mk-proto-stack">
              {hidden}
              <IdemField />
              <input type="hidden" name="action" value="close" />
              <TextAreaField
                label={f('closeReason')}
                hint={f('closeReasonHint')}
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={2}
                error={invalid('reason')}
              />
              <Button type="submit" variant="danger">
                {f('close')}
              </Button>
            </form>
          </details>
        )}
        {closed && v.closeReason && (
          <p>
            {f('closeReason')}: {v.closeReason}
          </p>
        )}
      </Section>

      <Section id="history" title={f('history')}>
        <ol className="mk-timeline">
          {v.history.map((h, i) => (
            <li key={i} className="mk-timeline__item mk-timeline__item--done">
              <span className="mk-timeline__dot" aria-hidden="true" />
              <div>
                <p className="mk-timeline__title">{t(`codes.vacancyStatus.${h.toStatus}`)}</p>
                <p className="mk-timeline__meta">
                  {fmtDateTime(h.occurredAt, locale)} ·{' '}
                  {f('historyBy', { role: label('role', h.actorRole) })}
                  {h.reason ? ` · ${h.reason}` : ''}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
