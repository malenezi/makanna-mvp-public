import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button, InlineAlert, StatusBadge } from '@makanna/ui';
import { load } from '../../../../../product/core-api';
import { readOutcome } from '../../../../../product/forms';
import { CONSENT_TONE } from '../../../../../product/tones';
import type { ConsentHistory, ConsentPurpose, Consents } from '../../../../../product/types';
import {
  IdemField,
  LoadFailed,
  OutcomeAlert,
  Section,
  fmtDate,
  fmtDateTime,
} from '../../../../../product/ui';
import { decideConsent, saveFirstRunConsents, withdrawConsent } from '../actions';

/** Per-person data: always rendered on request, never cached. */
export const dynamic = 'force-dynamic';

/** Withdrawal affects existing nominations per OD-27 (open); the page says so instead of deciding it. */
const OPEN_DECISION_PURPOSES = new Set(['matching', 'share_with_employer']);

/**
 * SK-01 consents (first run) and SK-12 privacy centre (J-SK-1 step 4, J-SK-4 steps 1–2, C7.1, C7.2,
 * BR-05): each purpose with its text version, what it allows and what happens without it; grant,
 * decline, withdraw with a confirmation step; the dated history.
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
  const confirmWithdraw = typeof sp.withdraw === 'string' ? sp.withdraw : undefined;
  const t = await getTranslations('app');
  const p = await getTranslations('app.seeker.privacy');
  const [consents, history] = await Promise.all([
    load<Consents>('/me/consents'),
    load<ConsentHistory>('/me/consents/history'),
  ]);
  if ('error' in consents) return <LoadFailed />;
  const lang = locale === 'ar' ? 'ar' : 'en';
  const titleOf = new Map(consents.data.purposes.map((c) => [c.purpose, c.current.title[lang]]));
  const hidden = <input type="hidden" name="locale" value={locale} />;
  const undecided = consents.data.purposes.filter((c) => c.state === 'none');

  const purposeText = (c: ConsentPurpose) => (
    <>
      <p>
        <strong>{p('allows')}</strong> {c.current.allows[lang]}
      </p>
      <p>
        <strong>{p('without')}</strong> {c.current.without[lang]}
      </p>
      <p className="mk-note">
        {p('textVersion')} <bdi dir="ltr">{c.current.version}</bdi>
        {c.current.provisional && <> · {p('provisional')}</>}
      </p>
      <details className="mk-details">
        <summary>{p('details')}</summary>
        <p>{c.current.body[lang]}</p>
      </details>
    </>
  );

  return (
    <>
      <h1 className="mk-page-title">{p('title')}</h1>
      <p className="mk-lead">{p('intro')}</p>
      <OutcomeAlert outcome={outcome} />

      {!consents.data.firstRunComplete && (
        <Section id="first-run" title={p('firstRunTitle')}>
          <p className="mk-note">{p('firstRunHint')}</p>
          <form action={saveFirstRunConsents} className="mk-proto-stack">
            {hidden}
            <IdemField />
            {undecided.map((c) => (
              <fieldset
                key={c.purpose}
                className="mk-fieldset mk-proto-consent"
                data-testid={`first-run-${c.purpose}`}
              >
                <legend className="mk-proto-skill__name">{c.current.title[lang]}</legend>
                <input type="hidden" name="purpose" value={c.purpose} />
                <input type="hidden" name={`version_${c.purpose}`} value={c.current.version} />
                {purposeText(c)}
                <div className="mk-proto-inline">
                  <label className="mk-choice">
                    <input
                      type="radio"
                      className="mk-choice__radio"
                      name={`decision_${c.purpose}`}
                      value="grant"
                      required
                    />
                    <span className="mk-choice__text">{p('agree')}</span>
                  </label>
                  <label className="mk-choice">
                    <input
                      type="radio"
                      className="mk-choice__radio"
                      name={`decision_${c.purpose}`}
                      value="decline"
                    />
                    <span className="mk-choice__text">{p('disagree')}</span>
                  </label>
                </div>
              </fieldset>
            ))}
            <Button type="submit">{p('saveChoices')}</Button>
          </form>
        </Section>
      )}

      {await Promise.all(
        consents.data.purposes
          .filter((c) => c.state !== 'none')
          .map(async (c) => (
            <Section
              key={c.purpose}
              id={`p-${c.purpose}`}
              title={c.current.title[lang]}
              aside={
                <StatusBadge
                  label={t(`codes.consentState.${c.state}`)}
                  tone={CONSENT_TONE[c.state]}
                />
              }
            >
              {c.stateAt && (
                <p className="mk-note" data-testid={`since-${c.purpose}`}>
                  {p('since', { date: await fmtDate(c.stateAt) })}
                  {c.stateVersion !== null && (
                    <>
                      {' '}
                      · {t('common.version')} <bdi dir="ltr">{c.stateVersion}</bdi>
                    </>
                  )}
                </p>
              )}
              {purposeText(c)}
              {c.state === 'withdrawn' && c.withdrawalEffectiveBy && (
                <InlineAlert
                  tone="info"
                  title={p('effectiveBy', { date: fmtDateTime(c.withdrawalEffectiveBy, locale) })}
                />
              )}
              {c.newerTextAvailable && <InlineAlert tone="info" title={p('newerText')} />}
              {confirmWithdraw === c.purpose && c.state === 'granted' ? (
                <div
                  className="mk-proto-card mk-confirm"
                  role="group"
                  aria-labelledby={`w-${c.purpose}`}
                >
                  <p id={`w-${c.purpose}`} className="mk-proto-skill__name">
                    {p('withdrawTitle', { purpose: c.current.title[lang] })}
                  </p>
                  <p>{p('withdrawBody')}</p>
                  <p>{c.current.without[lang]}</p>
                  {OPEN_DECISION_PURPOSES.has(c.purpose) && <p>{p('withdrawOpenDecision')}</p>}
                  <div className="mk-actions">
                    <form action={withdrawConsent}>
                      {hidden}
                      <IdemField />
                      <input type="hidden" name="purpose" value={c.purpose} />
                      <Button type="submit" variant="danger">
                        {p('withdrawConfirm')}
                      </Button>
                    </form>
                    <a
                      className="mk-btn mk-btn--ghost"
                      href={`/${locale}/seeker/privacy#p-${c.purpose}`}
                    >
                      {t('common.cancel')}
                    </a>
                  </div>
                </div>
              ) : (
                <div className="mk-actions">
                  {c.state === 'granted' ? (
                    <>
                      {c.newerTextAvailable && (
                        <form action={decideConsent}>
                          {hidden}
                          <IdemField />
                          <input type="hidden" name="purpose" value={c.purpose} />
                          <input type="hidden" name="version" value={c.current.version} />
                          <input type="hidden" name="decision" value="grant" />
                          <Button type="submit" variant="secondary">
                            {p('grantNewer')}
                          </Button>
                        </form>
                      )}
                      <a
                        className="mk-btn mk-btn--secondary"
                        href={`/${locale}/seeker/privacy?withdraw=${c.purpose}#p-${c.purpose}`}
                      >
                        {p('withdraw')}
                      </a>
                    </>
                  ) : (
                    <form action={decideConsent}>
                      {hidden}
                      <IdemField />
                      <input type="hidden" name="purpose" value={c.purpose} />
                      <input type="hidden" name="version" value={c.current.version} />
                      <input type="hidden" name="decision" value="grant" />
                      <Button type="submit" variant="secondary">
                        {p('grant')}
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </Section>
          )),
      )}

      <Section id="history" title={p('history')}>
        {'error' in history ? (
          <LoadFailed />
        ) : history.data.items.length === 0 ? (
          <p className="mk-note">{p('historyEmpty')}</p>
        ) : (
          <div className="mk-table-wrap">
            <table className="mk-table" data-testid="consent-history">
              <caption className="mk-sr-only">{p('history')}</caption>
              <thead>
                <tr>
                  <th scope="col">{p('colPurpose')}</th>
                  <th scope="col">{p('colAction')}</th>
                  <th scope="col">{p('colVersion')}</th>
                  <th scope="col">{p('colDate')}</th>
                </tr>
              </thead>
              <tbody>
                {history.data.items.map((h, i) => (
                  <tr key={i}>
                    <td>{titleOf.get(h.purpose) ?? h.purpose}</td>
                    <td>{t(`codes.consentAction.${h.action}`)}</td>
                    <td>
                      <bdi dir="ltr">{h.version}</bdi>
                    </td>
                    <td>{fmtDateTime(h.occurredAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mk-note">{p('dsrNote')}</p>
      </Section>
    </>
  );
}
