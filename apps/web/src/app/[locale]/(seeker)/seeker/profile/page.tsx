import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button, InlineAlert, StatusBadge, TextField } from '@makanna/ui';
import { load } from '../../../../../product/core-api';
import { readOutcome } from '../../../../../product/forms';
import { CV_TONE } from '../../../../../product/tones';
import {
  nameOf,
  type Consents,
  type CvList,
  type Profile,
  type ProfileSettings,
  type ReferenceItem,
} from '../../../../../product/types';
import {
  IdemField,
  LoadFailed,
  OutcomeAlert,
  SelectField,
  Section,
  TextAreaField,
  fieldError,
  fmtDate,
} from '../../../../../product/ui';
import {
  addExperience,
  addQualification,
  addSkill,
  confirmSkills,
  deleteCv,
  removeExperience,
  removeQualification,
  removeSkill,
  saveProfile,
  uploadCv,
} from '../actions';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

/**
 * SK-03 manual profile, SK-04 CV upload and SK-05 skills (J-SK-1 steps 5–8). No protected attribute is
 * asked for; the CV needs the cv_processing consent; skills carry their provenance and count for
 * matching only once confirmed.
 */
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
  const skillQuery = typeof sp.skill === 'string' ? sp.skill.trim().slice(0, 100) : '';
  const t = await getTranslations('app');
  const m = await getTranslations('app.seeker.profile');
  const [profile, settings, consents, cv, found] = await Promise.all([
    load<Profile>('/me/profile'),
    load<ProfileSettings>('/me/profile/settings'),
    load<Consents>('/me/consents'),
    load<CvList>('/me/cv'),
    skillQuery.length >= 2
      ? load<{ items: ReferenceItem[] }>(
          `/reference/skills?q=${encodeURIComponent(skillQuery)}&limit=8`,
        )
      : null,
  ]);
  if ('error' in profile || 'error' in settings) return <LoadFailed />;
  const p = profile.data;
  const cfg = settings.data;
  const cvConsent =
    'data' in consents &&
    consents.data.purposes.some((c) => c.purpose === 'cv_processing' && c.state === 'granted');
  const invalid = (k: string) => fieldError(outcome, k, t('common.fieldInvalid'));
  const label = (group: string, code: string | null) =>
    code
      ? t.has(`codes.${group}.${code}`)
        ? t(`codes.${group}.${code}`)
        : code
      : t('common.none');
  const hidden = <input type="hidden" name="locale" value={locale} />;
  const sep = locale === 'ar' ? '، ' : ', ';
  const current = 'data' in cv ? cv.data.current : null;
  const lastRejected = 'data' in cv && cv.data.items[0]?.status === 'rejected';
  const kb = (n: number | null) => (n === null ? '' : `${Math.max(1, Math.round(n / 1024))} KB`);

  return (
    <>
      <h1 className="mk-page-title">{m('title')}</h1>
      <OutcomeAlert outcome={outcome} />

      <Section id="basics" title={m('basics')}>
        <p className="mk-note">{m('protectedNote')}</p>
        <form action={saveProfile} className="mk-proto-stack">
          {hidden}
          <div className="mk-form-grid">
            <TextField
              label={m('fullName')}
              name="fullName"
              defaultValue={p.fullName ?? ''}
              maxLength={200}
              autoComplete="name"
              error={invalid('fullName')}
            />
            <TextField
              label={m('email')}
              name="email"
              type="email"
              ltr
              defaultValue={p.email ?? ''}
              autoComplete="email"
              error={invalid('email')}
            />
            <TextField
              label={m('city')}
              name="city"
              defaultValue={p.city ?? ''}
              maxLength={100}
              error={invalid('city')}
            />
            <TextField
              label={m('preferredCities')}
              hint={m('preferredCitiesHint')}
              name="preferredCities"
              defaultValue={p.preferredCities.join(sep)}
              error={invalid('preferredCities')}
            />
            {['ar', 'en'].map((code) => (
              <SelectField
                key={code}
                label={m('languageLevelFor', { language: t(`codes.language.${code}`) })}
                name={`lang_${code}`}
                defaultValue={p.languages.find((l) => l.code === code)?.level ?? ''}
                emptyLabel={t('common.none')}
                options={cfg.languageLevels.map((c) => ({
                  value: c,
                  label: label('languageLevel', c),
                }))}
              />
            ))}
          </div>
          <fieldset className="mk-fieldset">
            <legend className="mk-field__label">{m('contractTypes')}</legend>
            <div className="mk-proto-inline">
              {cfg.contractTypes.map((c) => (
                <label key={c} className="mk-choice">
                  <input
                    type="checkbox"
                    className="mk-choice__checkbox"
                    name="preferredContractTypes"
                    value={c}
                    defaultChecked={p.preferredContractTypes.includes(c)}
                  />
                  <span className="mk-choice__text">{label('contractType', c)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mk-note">{m('encryptedNote')}</p>
          <div className="mk-actions">
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Section>

      <Section id="cv" title={m('cv')}>
        {lastRejected && <InlineAlert tone="warning" title={m('cvLastRejected')} />}
        {current ? (
          <div className="mk-proto-row" data-testid="cv-current">
            <div>
              <p className="mk-proto-skill__name">
                {m('cvCurrent')}:{' '}
                <bdi dir="ltr">
                  {current.format?.toUpperCase()} · {kb(current.bytes)}
                </bdi>
              </p>
              <p className="mk-note">{await fmtDate(current.createdAt)}</p>
            </div>
            <StatusBadge
              label={label('cvStatus', current.status)}
              tone={CV_TONE[current.status] ?? 'neutral'}
            />
            <form action={deleteCv}>
              {hidden}
              <input type="hidden" name="id" value={current.id} />
              <Button type="submit" size="sm" variant="ghost">
                {m('cvDelete')}
              </Button>
            </form>
          </div>
        ) : (
          <p className="mk-note">{m('cvNone')}</p>
        )}
        {current?.status === 'scan_pending' && <p className="mk-note">{m('cvPendingNote')}</p>}
        {cvConsent ? (
          <form action={uploadCv} className="mk-proto-inline">
            {hidden}
            <IdemField />
            <TextField
              label={m('cvFile')}
              hint={m('cvHint')}
              name="cv"
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              required
              error={
                invalid('cv') && outcome.error
                  ? t(
                      t.has(`errors.${outcome.error}`)
                        ? `errors.${outcome.error}`
                        : 'errors.generic',
                    )
                  : undefined
              }
            />
            <Button type="submit" variant="secondary">
              {m('cvUpload')}
            </Button>
          </form>
        ) : (
          <InlineAlert
            tone="info"
            title={m('cvConsent')}
            action={
              <a className="mk-link" href={`/${locale}/seeker/privacy`}>
                {m('cvConsentLink')}
              </a>
            }
          />
        )}
      </Section>

      <Section id="experiences" title={m('experiences')}>
        {p.experiences.length === 0 ? (
          <p className="mk-note">{m('experiencesEmpty')}</p>
        ) : (
          <ul className="mk-proto-list" data-testid="experiences">
            {p.experiences.map((e) => (
              <li key={e.id} className="mk-proto-row">
                <div>
                  <p className="mk-proto-skill__name">
                    {e.title}
                    {e.employerName ? ` · ${e.employerName}` : ''}
                  </p>
                  <p className="mk-note">
                    <bdi dir="ltr">{e.start}</bdi> –{' '}
                    {e.current ? m('present') : <bdi dir="ltr">{e.end ?? ''}</bdi>}
                  </p>
                </div>
                <form action={removeExperience}>
                  {hidden}
                  <input type="hidden" name="id" value={e.id} />
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    aria-label={`${t('common.remove')}: ${e.title}`}
                  >
                    {t('common.remove')}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={addExperience} className="mk-proto-stack">
          {hidden}
          <IdemField />
          <div className="mk-form-grid">
            <TextField
              label={m('expTitle')}
              name="title"
              required
              maxLength={200}
              error={invalid('title')}
            />
            <TextField
              label={m('expEmployer')}
              name="employerName"
              maxLength={200}
              error={invalid('employerName')}
            />
            <TextField
              label={m('expStart')}
              name="start"
              type="month"
              ltr
              required
              error={invalid('start')}
            />
            <TextField label={m('expEnd')} name="end" type="month" ltr error={invalid('end')} />
          </div>
          <label className="mk-choice">
            <input type="checkbox" className="mk-choice__checkbox" name="current" />
            <span className="mk-choice__text">{m('expCurrent')}</span>
          </label>
          <TextAreaField label={m('expDescription')} name="description" maxLength={4000} rows={3} />
          <Button type="submit" variant="secondary">
            {m('expAdd')}
          </Button>
        </form>
      </Section>

      <Section id="qualifications" title={m('qualifications')}>
        {p.qualifications.length === 0 ? (
          <p className="mk-note">{m('qualificationsEmpty')}</p>
        ) : (
          <ul className="mk-proto-list" data-testid="qualifications">
            {p.qualifications.map((q) => (
              <li key={q.id} className="mk-proto-row">
                <div>
                  <p className="mk-proto-skill__name">
                    {label('qualificationLevel', q.level)}
                    {q.field ? ` · ${q.field}` : ''}
                  </p>
                  <p className="mk-note">
                    {q.institution ?? ''} {q.year ? <bdi dir="ltr">{q.year}</bdi> : null}
                  </p>
                </div>
                <form action={removeQualification}>
                  {hidden}
                  <input type="hidden" name="id" value={q.id} />
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    aria-label={`${t('common.remove')}: ${label('qualificationLevel', q.level)}`}
                  >
                    {t('common.remove')}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={addQualification} className="mk-proto-stack">
          {hidden}
          <IdemField />
          <div className="mk-form-grid">
            <SelectField
              label={m('qualLevel')}
              name="level"
              required
              emptyLabel=""
              options={cfg.qualificationLevels.map((c) => ({
                value: c,
                label: label('qualificationLevel', c),
              }))}
              error={invalid('level')}
            />
            <TextField
              label={m('qualField')}
              name="field"
              maxLength={200}
              error={invalid('field')}
            />
            <TextField
              label={m('qualInstitution')}
              name="institution"
              maxLength={200}
              error={invalid('institution')}
            />
            <TextField
              label={m('qualYear')}
              name="year"
              type="number"
              min={1950}
              max={2100}
              ltr
              error={invalid('year')}
            />
          </div>
          <Button type="submit" variant="secondary">
            {m('qualAdd')}
          </Button>
        </form>
      </Section>

      <Section
        id="skills"
        title={m('skills')}
        aside={
          <StatusBadge
            label={p.skillsConfirmedAt ? m('confirmedBadge') : m('unconfirmedBadge')}
            tone={p.skillsConfirmedAt ? 'success' : 'neutral'}
          />
        }
      >
        <p data-testid="skills-confirmation">
          {p.skillsConfirmedAt
            ? m('skillsConfirmedAt', { date: await fmtDate(p.skillsConfirmedAt) })
            : m('skillsNotConfirmed')}
        </p>
        {p.skills.length === 0 ? (
          <p className="mk-note">{m('skillsEmpty')}</p>
        ) : (
          <ul className="mk-proto-list" data-testid="seeker-skills">
            {p.skills.map((s) => (
              <li key={s.code} className="mk-proto-skill">
                <div>
                  <p className="mk-proto-skill__name">{nameOf(s, locale)}</p>
                  <p className="mk-note">
                    {label('skillSource', s.source)}
                    {s.confidence !== null && (
                      <>
                        {' '}
                        · {m('confidence')} <bdi dir="ltr">{Math.round(s.confidence * 100)}%</bdi>
                      </>
                    )}
                  </p>
                  {s.evidence && <blockquote className="mk-proto-quote">{s.evidence}</blockquote>}
                </div>
                <form action={removeSkill}>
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
              </li>
            ))}
          </ul>
        )}
        <form
          method="get"
          action={`/${locale}/seeker/profile#skills`}
          className="mk-proto-inline"
          role="search"
        >
          <TextField
            label={m('skillSearch')}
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
        {found &&
          ('error' in found ? (
            <LoadFailed />
          ) : found.data.items.length === 0 ? (
            <p className="mk-note">{t('common.noResults')}</p>
          ) : (
            <ul className="mk-proto-list" aria-label={m('skillSearch')}>
              {found.data.items
                .filter((r) => !p.skills.some((s) => s.code === r.code))
                .map((r) => (
                  <li key={r.code} className="mk-proto-row">
                    <div>
                      <p className="mk-proto-skill__name">{nameOf(r, locale)}</p>
                    </div>
                    <form action={addSkill}>
                      {hidden}
                      <input type="hidden" name="code" value={r.code} />
                      <Button
                        type="submit"
                        size="sm"
                        variant="secondary"
                        aria-label={`${m('addSkill')}: ${nameOf(r, locale)}`}
                      >
                        {m('addSkill')}
                      </Button>
                    </form>
                  </li>
                ))}
            </ul>
          ))}
        {p.skills.length > 0 && !p.skillsConfirmedAt && (
          <form action={confirmSkills}>
            {hidden}
            <IdemField />
            <Button type="submit">{m('confirmSkills')}</Button>
          </form>
        )}
      </Section>
    </>
  );
}
