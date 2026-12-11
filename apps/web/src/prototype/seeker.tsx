'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  Combobox,
  Dialog,
  DisclaimerBlock,
  EmptyState,
  FileUpload,
  InlineAlert,
  OtpInput,
  PROVISIONAL_STATUS_TONES,
  RadioGroup,
  ReasonCard,
  StatusBadge,
  StatusTimeline,
  Stepper,
  Switch,
  TextField,
} from '@makanna/ui';
import { COPY } from './copy';
import {
  ALL_SKILL_LABELS,
  CANDIDATES,
  ESTABLISHMENT,
  EXTRACTED_SKILLS,
  INTERVIEW_SLOTS,
  SEEKER,
  SKILL_CATALOGUE,
  STATUSES,
  VACANCY,
  pick,
  type Loc,
} from './data';
import { useProto } from './store';
import { Link, usePaths } from './links';

const ORDER = STATUSES.filter((s) => s !== 'closed');

export function SeekerScreen({ locale, path }: { locale: Loc; path: string[] }): ReactNode {
  const [first, id, sub] = path;
  switch (first) {
    case 'invite':
      return <Invite locale={locale} />;
    case 'sign-in':
      return <SignIn locale={locale} />;
    case 'otp':
      return <Otp locale={locale} />;
    case 'consents':
      return <Consents locale={locale} />;
    case 'cv':
      return <Cv locale={locale} />;
    case 'skills':
      return <Skills locale={locale} />;
    case 'profile':
      return <Profile locale={locale} />;
    case 'privacy':
      return <Privacy locale={locale} />;
    case 'nominations':
      if (!id) return <Nominations locale={locale} />;
      if (sub === 'interview') return <Interview locale={locale} />;
      if (sub === 'offer') return <Offer locale={locale} />;
      if (sub === 'joining') return <Joining locale={locale} />;
      return <Nomination locale={locale} />;
    default:
      return <Home locale={locale} />;
  }
}

function Invite({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  return (
    <section className="mk-proto-card">
      <h1 className="mk-page-title">{t.inviteTitle}</h1>
      <p>{t.inviteBody}</p>
      <p className="mk-note">{t.invitePrivacy}</p>
      <Link className="mk-btn mk-btn--primary" href={p('seeker', 'sign-in')}>
        {t.continue}
      </Link>
    </section>
  );
}

function SignIn({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const [phone, setPhone] = useState(SEEKER.phone);
  return (
    <form
      className="mk-proto-card"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(p('seeker', 'otp'));
      }}
    >
      <h1 className="mk-page-title">{t.sendCode}</h1>
      <TextField
        label={t.phone}
        hint={t.phoneHint}
        ltr
        inputMode="tel"
        autoComplete="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <Button type="submit">{t.sendCode}</Button>
      <p className="mk-note">{t.neutralSent}</p>
    </form>
  );
}

function Otp({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const [code, setCode] = useState('');
  return (
    <form
      className="mk-proto-card"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(p('seeker', 'consents'));
      }}
    >
      <h1 className="mk-page-title">{t.otp}</h1>
      <p className="mk-note">{t.otpHint}</p>
      <OtpInput label={t.otp} value={code} onChange={setCode} digitLabel={t.digit} />
      <Button type="submit" disabled={code.length < 6}>
        {t.verify}
      </Button>
      <p className="mk-note">{t.resendIn}</p>
    </form>
  );
}

function Consents({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { s, dispatch } = useProto();
  const [c, setC] = useState<Record<string, boolean>>(s.consents);
  return (
    <>
      <Stepper label={t.steps.join('، ')} steps={t.steps} current={0} stepOf={t.stepOf} />
      <h1 className="mk-page-title">{t.consentsTitle}</h1>
      <p className="mk-lead">{t.consentsLead}</p>
      <div className="mk-proto-stack">
        {Object.entries(t.purposes).map(([key, [title, body]]) => (
          <div key={key} className="mk-proto-consent">
            <Switch label={title} checked={!!c[key]} onChange={(v) => setC({ ...c, [key]: v })} />
            <p className="mk-note">{body}</p>
          </div>
        ))}
      </div>
      {!c.matching && <InlineAlert tone="warning" title={t.matchingOff} />}
      <Button
        onClick={() => {
          dispatch({ type: 'set', patch: { consents: c } });
          router.push(p('seeker'));
        }}
      >
        {t.saveChoices}
      </Button>
    </>
  );
}

function Home({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s } = useProto();
  return (
    <>
      <h1 className="mk-page-title">
        {t.homeTitle(pick(SEEKER.name, locale).split(' ')[0] ?? '')}
      </h1>
      {s.skillsConfirmed ? (
        <section className="mk-proto-card">
          <InlineAlert tone="success" title={t.profileReady}>
            {t.profileReadyBody}
          </InlineAlert>
          <div className="mk-actions">
            <Link className="mk-btn mk-btn--primary" href={p('seeker', 'nominations')}>
              {t.openNominations}
            </Link>
            <Link className="mk-btn mk-btn--secondary" href={p('seeker', 'skills')}>
              {t.editSkills}
            </Link>
          </div>
        </section>
      ) : (
        <section className="mk-proto-card">
          <Stepper label={t.steps.join('، ')} steps={t.steps} current={1} stepOf={t.stepOf} />
          <p>{t.homeFirstRun}</p>
          <div className="mk-actions">
            <Link className="mk-btn mk-btn--primary" href={p('seeker', 'cv')}>
              {t.uploadCv}
            </Link>
            <Link className="mk-btn mk-btn--secondary" href={p('seeker', 'profile')}>
              {t.manualEntry}
            </Link>
          </div>
        </section>
      )}
    </>
  );
}

const STAGES = ['uploading', 'scanning', 'parsing', 'extracting', 'done'] as const;

function Cv({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s, dispatch } = useProto();
  useEffect(() => {
    if (s.cvStage === 'idle' || s.cvStage === 'done') return;
    const i = STAGES.indexOf(s.cvStage);
    const timer = setTimeout(
      () => dispatch({ type: 'set', patch: { cvStage: STAGES[i + 1] } }),
      900,
    );
    return () => clearTimeout(timer);
  }, [s.cvStage, dispatch]);
  return (
    <>
      <Stepper label={t.steps.join('، ')} steps={t.steps} current={1} stepOf={t.stepOf} />
      <h1 className="mk-page-title">{t.cvTitle}</h1>
      <FileUpload
        label={t.cvLabel}
        chooseLabel={t.choose}
        dropLabel={t.drop}
        constraints={t.constraints}
        accept=".pdf,.docx"
        stage={s.cvStage}
        stageLabels={t.uploadStages}
        fileName={s.cvStage === 'idle' ? undefined : 'cv-sample.pdf'}
        retryLabel={t.retry}
        replaceLabel={t.replace}
        onFile={() => dispatch({ type: 'set', patch: { cvStage: 'uploading' } })}
        onRetry={() => dispatch({ type: 'set', patch: { cvStage: 'uploading' } })}
      />
      <div className="mk-actions">
        {s.cvStage === 'idle' && (
          <Button
            variant="secondary"
            onClick={() => dispatch({ type: 'set', patch: { cvStage: 'uploading' } })}
          >
            {t.simulateUpload}
          </Button>
        )}
        {s.cvStage === 'done' && (
          <Link className="mk-btn mk-btn--primary" href={p('seeker', 'skills')}>
            {t.reviewSkills}
          </Link>
        )}
      </div>
    </>
  );
}

function Skills({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { s, dispatch } = useProto();
  const [adding, setAdding] = useState<string | null>(null);
  const extracted = Object.fromEntries(EXTRACTED_SKILLS.map((k) => [k.id, k]));
  const options = SKILL_CATALOGUE.filter((k) => !s.skills.includes(k.id)).map((k) => ({
    value: k.id,
    label: pick(k.label, locale),
  }));
  return (
    <>
      <Stepper label={t.steps.join('، ')} steps={t.steps} current={2} stepOf={t.stepOf} />
      <h1 className="mk-page-title">{t.skillsTitle}</h1>
      <p className="mk-lead">{t.skillsLead}</p>
      <ul className="mk-proto-list">
        {s.skills.map((id) => {
          const k = extracted[id];
          return (
            <li key={id} className="mk-proto-skill">
              <div>
                <p className="mk-proto-skill__name">{pick(ALL_SKILL_LABELS[id]!, locale)}</p>
                {k && (
                  <p className="mk-note">
                    {t.evidence}: {pick(k.evidence, locale)}
                  </p>
                )}
              </div>
              {k && (
                <StatusBadge
                  label={t.confidence[k.confidence]}
                  tone={
                    k.confidence === 'low'
                      ? 'warning'
                      : k.confidence === 'medium'
                        ? 'info'
                        : 'success'
                  }
                />
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label={`${t.remove}: ${pick(ALL_SKILL_LABELS[id]!, locale)}`}
                onClick={() =>
                  dispatch({ type: 'set', patch: { skills: s.skills.filter((x) => x !== id) } })
                }
              >
                {t.remove}
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mk-proto-inline">
        <Combobox
          label={t.addSkill}
          hint={t.addSkillHint}
          options={options}
          value={adding}
          onChange={setAdding}
          emptyText={t.noSkill}
        />
        <Button
          variant="secondary"
          disabled={!adding}
          onClick={() => {
            if (adding) dispatch({ type: 'set', patch: { skills: [...s.skills, adding] } });
            setAdding(null);
          }}
        >
          {t.addSkill}
        </Button>
      </div>
      <Button
        disabled={s.skills.length === 0}
        onClick={() => {
          dispatch({ type: 'set', patch: { skillsConfirmed: true } });
          router.push(p('seeker'));
        }}
      >
        {t.confirmSkills}
      </Button>
    </>
  );
}

function Profile({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  return (
    <form
      className="mk-proto-stack"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(p('seeker', 'skills'));
      }}
    >
      <h1 className="mk-page-title">{t.profileTitle}</h1>
      <TextField label={t.city} defaultValue={pick(SEEKER.city, locale)} />
      <TextField label={t.years} inputMode="numeric" ltr defaultValue="4" />
      <TextField label={t.lastRole} defaultValue={pick(VACANCY.title, locale)} />
      <Button type="submit">{t.saveProfile}</Button>
    </form>
  );
}

function Privacy({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { s, dispatch } = useProto();
  return (
    <>
      <h1 className="mk-page-title">{t.privacyTitle}</h1>
      <div className="mk-proto-stack">
        {Object.entries(t.purposes).map(([key, [title]]) => (
          <Switch
            key={key}
            label={title}
            checked={!!s.consents[key]}
            onChange={(v) =>
              dispatch({ type: 'set', patch: { consents: { ...s.consents, [key]: v } } })
            }
          />
        ))}
      </div>
    </>
  );
}

function statusLabel(locale: Loc, status: (typeof STATUSES)[number]): ReactNode {
  return (
    <StatusBadge label={COPY[locale].status[status]} tone={PROVISIONAL_STATUS_TONES[status]} />
  );
}

function Nominations({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s } = useProto();
  if (!s.published) {
    return (
      <>
        <h1 className="mk-page-title">{t.nominationsTitle}</h1>
        <EmptyState title={t.nominationsEmpty} body={t.nominationsEmptyBody} />
      </>
    );
  }
  return (
    <>
      <h1 className="mk-page-title">{t.nominationsTitle}</h1>
      <ul className="mk-proto-list">
        <li className="mk-proto-row">
          <div>
            <p className="mk-proto-skill__name">{pick(VACANCY.title, locale)}</p>
            <p className="mk-note">
              {pick(ESTABLISHMENT.name, locale)} · {pick(VACANCY.city, locale)}
            </p>
          </div>
          {statusLabel(locale, s.status)}
          <Link
            className="mk-btn mk-btn--secondary mk-btn--sm"
            href={p('seeker', 'nominations', 'n1')}
          >
            {t.open}
          </Link>
        </li>
      </ul>
    </>
  );
}

function Nomination({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s, dispatch } = useProto();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>();
  const me = CANDIDATES[0]!;
  const idx = s.status === 'closed' ? -1 : ORDER.indexOf(s.status);
  const next =
    s.status === 'approved_shared' && s.slotsOffered
      ? ['interview', t.interviewAction]
      : s.status === 'offer_issued'
        ? ['offer', t.offerAction]
        : s.status === 'joined' && !s.seekerJoinConfirmed
          ? ['joining', t.joiningAction]
          : null;
  return (
    <>
      <h1 className="mk-page-title">{pick(VACANCY.title, locale)}</h1>
      <p className="mk-note">
        {pick(ESTABLISHMENT.name, locale)} · {pick(VACANCY.city, locale)}
      </p>
      {statusLabel(locale, s.status)}
      {next ? (
        <Link className="mk-btn mk-btn--primary" href={p('seeker', 'nominations', 'n1', next[0]!)}>
          {next[1]}
        </Link>
      ) : (
        s.status !== 'closed' &&
        s.status !== 'joined' && <InlineAlert tone="info" title={t.waitEmployer} />
      )}
      <StatusTimeline
        label={t.timeline}
        items={ORDER.slice(1).map((st, i) => ({
          id: st,
          title: t.status[st],
          state: i + 1 < idx ? 'done' : i + 1 === idx ? 'current' : 'upcoming',
        }))}
      />
      <h2 className="mk-proto-h2">{t.whyNominated}</h2>
      {me.reasons.map((r, i) => (
        <ReasonCard
          key={i}
          kind={r.kind}
          tag={pick(r.tag, locale)}
          evidence={r.evidence ? pick(r.evidence, locale) : undefined}
        >
          {pick(r.text, locale)}
        </ReasonCard>
      ))}
      <DisclaimerBlock>{t.disclaimer}</DisclaimerBlock>
      {s.status !== 'closed' && s.status !== 'joined' && (
        <Button variant="danger" onClick={() => setOpen(true)}>
          {t.withdraw}
        </Button>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.withdrawTitle}
        description={t.withdrawBody}
        closeLabel={t.close}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t.cancel}
            </Button>
            <Button
              variant="danger"
              disabled={!reason}
              onClick={() => {
                dispatch({
                  type: 'set',
                  patch: { status: 'closed', closedReason: reason ?? null },
                });
                setOpen(false);
              }}
            >
              {t.withdraw}
            </Button>
          </>
        }
      >
        <RadioGroup
          legend={t.withdrawReason}
          name="withdraw"
          value={reason ?? ''}
          onChange={setReason}
          options={t.withdrawReasons.map((r) => ({ value: r, label: r }))}
        />
      </Dialog>
    </>
  );
}

function Interview({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { dispatch } = useProto();
  const [slot, setSlot] = useState<string>();
  return (
    <>
      <h1 className="mk-page-title">{t.chooseSlotTitle}</h1>
      <RadioGroup
        legend={t.chooseSlotLegend}
        name="slot"
        value={slot ?? ''}
        onChange={setSlot}
        options={INTERVIEW_SLOTS.map((x, i) => ({ value: String(i), label: pick(x, locale) }))}
      />
      <Button
        disabled={slot === undefined}
        onClick={() => {
          dispatch({ type: 'set', patch: { slot: Number(slot), status: 'interview_scheduled' } });
          router.push(p('seeker', 'nominations', 'n1'));
        }}
      >
        {t.confirmSlot}
      </Button>
    </>
  );
}

function Offer({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { dispatch } = useProto();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<string>();
  const done = (patch: Parameters<typeof dispatch>[0]) => {
    dispatch(patch);
    router.push(p('seeker', 'nominations', 'n1'));
  };
  return (
    <>
      <h1 className="mk-page-title">{t.offerTitle}</h1>
      <p>{t.offerBody}</p>
      {declining ? (
        <>
          <RadioGroup
            legend={t.declineReason}
            name="decline"
            value={reason ?? ''}
            onChange={setReason}
            options={t.declineReasons.map((r) => ({ value: r, label: r }))}
          />
          <div className="mk-actions">
            <Button variant="secondary" onClick={() => setDeclining(false)}>
              {t.back}
            </Button>
            <Button
              variant="danger"
              disabled={!reason}
              onClick={() =>
                done({ type: 'set', patch: { status: 'closed', closedReason: reason ?? null } })
              }
            >
              {t.decline}
            </Button>
          </div>
        </>
      ) : (
        <div className="mk-actions">
          <Button onClick={() => done({ type: 'set', patch: { status: 'offer_accepted' } })}>
            {t.accept}
          </Button>
          <Button variant="secondary" onClick={() => setDeclining(true)}>
            {t.decline}
          </Button>
        </div>
      )}
    </>
  );
}

function Joining({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { s, dispatch } = useProto();
  return (
    <>
      <h1 className="mk-page-title">{t.joiningTitle}</h1>
      {s.seekerJoinConfirmed ? (
        <InlineAlert tone="success" title={t.joiningDone} />
      ) : (
        <>
          <p>{t.joiningBody}</p>
          <div className="mk-actions">
            <Button onClick={() => dispatch({ type: 'set', patch: { seekerJoinConfirmed: true } })}>
              {t.joiningYes}
            </Button>
            <Button variant="secondary">{t.joiningNo}</Button>
          </div>
        </>
      )}
    </>
  );
}
