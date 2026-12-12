import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { InlineAlert, StatusBadge } from '@makanna/ui';
import { load } from '../../../../product/core-api';
import type { Consents, CvList, Profile } from '../../../../product/types';
import { LoadFailed, Section } from '../../../../product/ui';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

/** SK-02 seeker home: consents first, then CV or manual entry, then confirmed skills (J-SK-1). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('app.seeker');
  const shell = await getTranslations('shell');
  const [consents, profile, cv] = await Promise.all([
    load<Consents>('/me/consents'),
    load<Profile>('/me/profile'),
    load<CvList>('/me/cv'),
  ]);
  if ('error' in consents || 'error' in profile) return <LoadFailed />;
  const p = profile.data;
  const done = {
    consents: consents.data.firstRunComplete,
    cvOrManual:
      ('data' in cv && cv.data.current !== null) ||
      p.experiences.length + p.qualifications.length > 0,
    skills: p.skillsConfirmedAt !== null && p.skills.length > 0,
  };
  const steps = [
    {
      key: 'consents',
      label: t('stepConsents'),
      href: `/${locale}/seeker/privacy`,
      done: done.consents,
    },
    {
      key: 'cvOrManual',
      label: t('stepCvOrManual'),
      body: t('stepCvOrManualBody'),
      href: `/${locale}/seeker/profile#cv`,
      done: done.cvOrManual,
    },
    {
      key: 'skills',
      label: t('stepSkills'),
      href: `/${locale}/seeker/profile#skills`,
      done: done.skills,
    },
  ];
  return (
    <>
      <h1 className="mk-page-title">{shell('seeker.home')}</h1>
      <p className="mk-lead">{t('homeIntro')}</p>
      {!done.consents && (
        <InlineAlert
          tone="info"
          title={t('firstRun')}
          action={
            <a className="mk-btn mk-btn--primary" href={`/${locale}/seeker/privacy`}>
              {t('reviewConsents')}
            </a>
          }
        >
          {t('firstRunBody')}
        </InlineAlert>
      )}
      <Section
        id="readiness"
        title={t('readiness')}
        aside={
          <StatusBadge
            label={p.readiness.matchEligible ? t('eligible') : t('notEligible')}
            tone={p.readiness.matchEligible ? 'success' : 'neutral'}
          />
        }
      >
        {p.readiness.gaps.length > 0 && (
          <ul className="mk-proto-list" data-testid="profile-gaps">
            {p.readiness.gaps.map((g) => (
              <li key={g} className="mk-proto-row">
                <div>{t(`gaps.${g}`)}</div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section id="steps" title={t('steps')}>
        <ol className="mk-stepper">
          {steps.map((s, i) => (
            <li key={s.key} className="mk-stepper__step" data-state={s.done ? 'done' : 'todo'}>
              <span className="mk-stepper__num" aria-hidden="true">
                {s.done ? '✓' : <bdi>{i + 1}</bdi>}
              </span>
              <div>
                <a className="mk-link" href={s.href}>
                  {s.label}
                </a>
                {s.body && <p className="mk-note">{s.body}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
