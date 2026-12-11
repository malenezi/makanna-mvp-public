'use client';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ApprovedByLine,
  Button,
  ClassificationCard,
  DataTable,
  DisclaimerBlock,
  EmptyState,
  FitMarker,
  InlineAlert,
  PROVISIONAL_STATUS_TONES,
  RadioGroup,
  ReadinessIndicator,
  ReasonCard,
  ReasonChip,
  StageTrack,
  StatusBadge,
  Tabs,
  TextField,
  VersionStamp,
  type FitBand,
} from '@makanna/ui';
import { COPY } from './copy';
import { ALL_SKILL_LABELS, CANDIDATES, ESTABLISHMENT, POOL, VACANCY, pick, type Loc } from './data';
import { useProto, type ProtoState } from './store';
import { Link, usePaths } from './links';

export const fitBand = (score: number): FitBand =>
  score >= 0.8 ? 'high' : score >= 0.65 ? 'good' : 'moderate';

export function approvedIds(s: ProtoState): string[] {
  return [...s.order, ...s.added].filter((id) => s.decisions[id]?.action === 'approve');
}

export function EmployerScreen({ locale, path }: { locale: Loc; path: string[] }): ReactNode {
  const [first, vid, sub, cid, step] = path;
  if (first === 'register') return <Register locale={locale} />;
  if (first === 'pending') return <Pending locale={locale} />;
  if (first === 'vacancies') {
    if (!vid) return <Vacancies locale={locale} />;
    if (vid === 'new') return <Editor locale={locale} />;
    if (sub === 'classification') return <Classification locale={locale} />;
    if (sub === 'candidates' && cid) return <CandidateFile locale={locale} id={cid} step={step} />;
    return <VacancyFile locale={locale} />;
  }
  return <Dashboard locale={locale} />;
}

function Register({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { s, dispatch } = useProto();
  const [size, setSize] = useState<string>(t.sizes[1]!);
  if (s.establishment !== 'none') {
    return (
      <>
        <h1 className="mk-page-title">{pick(ESTABLISHMENT.name, locale)}</h1>
        <StatusBadge
          label={s.establishment === 'active' ? t.estActive : t.pendingTitle}
          tone={s.establishment === 'active' ? 'success' : 'warning'}
        />
      </>
    );
  }
  return (
    <form
      className="mk-proto-stack"
      onSubmit={(e) => {
        e.preventDefault();
        dispatch({ type: 'set', patch: { establishment: 'pending' } });
        router.push(p('employer', 'pending'));
      }}
    >
      <h1 className="mk-page-title">{t.registerTitle}</h1>
      <TextField label={t.estName} defaultValue={pick(ESTABLISHMENT.name, locale)} required />
      <TextField
        label={t.crNumber}
        hint={t.crHint}
        ltr
        inputMode="numeric"
        defaultValue="7000000001"
        required
      />
      <TextField label={t.activity} defaultValue={pick(ESTABLISHMENT.activity, locale)} />
      <RadioGroup
        legend={t.size}
        name="size"
        value={size}
        onChange={setSize}
        options={t.sizes.map((x) => ({ value: x, label: x }))}
      />
      <Button type="submit">{t.submitRegistration}</Button>
    </form>
  );
}

function Pending({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { s, dispatch } = useProto();
  return (
    <>
      <h1 className="mk-page-title">{t.pendingTitle}</h1>
      <InlineAlert tone="info">{t.pendingBody}</InlineAlert>
      <div className="mk-actions">
        <Link className="mk-btn mk-btn--secondary" href={p('employer', 'vacancies', 'new')}>
          {t.newVacancy}
        </Link>
        {s.establishment === 'pending' && (
          <Button
            variant="ghost"
            onClick={() => {
              dispatch({ type: 'set', patch: { establishment: 'active' } });
              router.push(p('employer'));
            }}
          >
            {t.simulateActivation}
          </Button>
        )}
      </div>
    </>
  );
}

function Dashboard({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const { s } = useProto();
  const approved = s.published ? approvedIds(s).length : 0;
  const values = [
    s.vacancy === 'published' ? 1 : 0,
    approved,
    ['interview_scheduled', 'interviewed', 'offer_issued', 'offer_accepted', 'joined'].includes(
      s.status,
    )
      ? 1
      : 0,
    s.status === 'joined' ? 1 : 0,
  ];
  return (
    <>
      <h1 className="mk-page-title">{t.dashboardTitle}</h1>
      {s.establishment === 'pending' && <InlineAlert tone="warning" title={t.pendingTitle} />}
      <div className="mk-proto-kpis">
        {t.indicators.map(([label], i) => (
          <div key={label} className="mk-proto-kpi">
            <span className="mk-proto-kpi__value">
              <bdi>{values[i]}</bdi>
            </span>
            <span className="mk-proto-kpi__label">{label}</span>
          </div>
        ))}
      </div>
      <p className="mk-note">{t.freshness}</p>
    </>
  );
}

function Vacancies({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s } = useProto();
  const approved = s.published ? approvedIds(s).length : 0;
  return (
    <>
      <div className="mk-proto-head">
        <h1 className="mk-page-title">{t.vacanciesTitle}</h1>
        <Link className="mk-btn mk-btn--primary" href={p('employer', 'vacancies', 'new')}>
          {t.newVacancy}
        </Link>
      </div>
      <DataTable
        caption={t.vacanciesTitle}
        responsive
        rowKey={(r) => r.id}
        rows={[{ id: 'v1' }]}
        columns={[
          {
            key: 'title',
            header: t.colTitle,
            cell: () => (
              <Link href={p('employer', 'vacancies', 'v1')}>{pick(VACANCY.title, locale)}</Link>
            ),
          },
          { key: 'city', header: t.colCity, cell: () => pick(VACANCY.city, locale) },
          {
            key: 'status',
            header: t.colStatus,
            cell: () => (
              <StatusBadge
                label={t.vacancyStatus[s.vacancy]}
                tone={s.vacancy === 'published' ? 'success' : 'neutral'}
              />
            ),
          },
          { key: 'n', header: t.colCandidates, numeric: true, cell: () => approved },
        ]}
      />
    </>
  );
}

function Editor({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { dispatch } = useProto();
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mk-proto-stack"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setTimeout(() => {
          dispatch({ type: 'set', patch: { vacancy: 'extracted' } });
          router.push(p('employer', 'vacancies', 'v1', 'classification'));
        }, 900);
      }}
    >
      <h1 className="mk-page-title">{t.editorTitle}</h1>
      <TextField label={t.jobTitle} defaultValue={pick(VACANCY.title, locale)} required />
      <TextField label={t.colCity} defaultValue={pick(VACANCY.city, locale)} />
      <label className="mk-field">
        <span className="mk-field__label">{t.description}</span>
        <span className="mk-field__hint">{t.descriptionHint}</span>
        <textarea
          className="mk-input mk-proto-textarea"
          rows={4}
          defaultValue={pick(VACANCY.description, locale)}
        />
      </label>
      <Button type="submit" loading={busy}>
        {busy ? t.extracting : t.extract}
      </Button>
    </form>
  );
}

function SkillList({ ids, locale }: { ids: string[]; locale: Loc }): ReactNode {
  return (
    <ul className="mk-proto-chips">
      {ids.map((id) => (
        <li key={id}>
          <StatusBadge label={pick(ALL_SKILL_LABELS[id]!, locale)} tone="brand" />
        </li>
      ))}
    </ul>
  );
}

function Classification({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const router = useRouter();
  const { s, dispatch } = useProto();
  const confirmed = s.vacancy === 'confirmed' || s.vacancy === 'published';
  const values = [VACANCY.occupation, VACANCY.family, VACANCY.level, VACANCY.context];
  return (
    <>
      <h1 className="mk-page-title">{t.classificationTitle}</h1>
      <ClassificationCard
        title={pick(VACANCY.title, locale)}
        axes={t.axes.map((label, i) => ({
          key: String(i),
          label,
          value: pick(values[i]!, locale),
          origin: confirmed || i === 3 ? 'confirmed' : 'suggested',
        }))}
        originLabels={{ suggested: t.suggested, confirmed: t.confirmedLabel }}
        localization={{
          label: t.localization,
          note: t.localizationNote,
          source: t.source,
          date: t.sourceDate,
        }}
      />
      <h2 className="mk-proto-h2">{t.requiredSkills}</h2>
      <SkillList ids={VACANCY.required} locale={locale} />
      <h2 className="mk-proto-h2">{t.preferredSkills}</h2>
      <SkillList ids={VACANCY.preferred} locale={locale} />
      {!confirmed && (
        <Button
          onClick={() => {
            dispatch({ type: 'set', patch: { vacancy: 'confirmed' } });
            router.push(p('employer', 'vacancies', 'v1'));
          }}
        >
          {t.confirmClassification}
        </Button>
      )}
    </>
  );
}

function VacancyFile({ locale }: { locale: Loc }): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s, dispatch } = useProto();
  const [tab, setTab] = useState('overview');
  const ids = s.published ? approvedIds(s) : [];
  const all = [...CANDIDATES, ...POOL];
  const readiness = ids.length >= 3 ? 'ready' : s.vacancy === 'published' ? 'near' : 'gap';
  const stages = [
    t.vacancyStatus.draft,
    t.vacancyStatus.confirmed,
    t.vacancyStatus.published,
    t.tabs.shortlist,
  ];
  const stage = s.published ? 3 : s.vacancy === 'published' ? 2 : s.vacancy === 'confirmed' ? 1 : 0;
  const overview = (
    <div className="mk-proto-stack">
      <StageTrack label={t.tabs.overview} stages={stages} current={stage} />
      <p>{pick(VACANCY.description, locale)}</p>
      {s.vacancy === 'extracted' || s.vacancy === 'draft' ? (
        <Link
          className="mk-btn mk-btn--primary"
          href={p('employer', 'vacancies', 'v1', 'classification')}
        >
          {t.confirmClassification}
        </Link>
      ) : s.vacancy === 'confirmed' ? (
        s.establishment === 'active' ? (
          <Button onClick={() => dispatch({ type: 'set', patch: { vacancy: 'published' } })}>
            {t.publish}
          </Button>
        ) : (
          <InlineAlert tone="warning" title={t.publishBlocked} />
        )
      ) : (
        <ReadinessIndicator
          state={readiness}
          label={t.readiness[readiness]}
          explanation={t.readinessExplain[readiness]}
          rule={t.readinessRule}
          ruleButtonLabel={t.howCalculated}
        />
      )}
    </div>
  );
  const shortlist = ids.length ? (
    <div className="mk-proto-stack">
      <ApprovedByLine>{t.approvedBy}</ApprovedByLine>
      <ul className="mk-proto-list">
        {ids.map((id) => {
          const c = all.find((x) => x.id === id)!;
          return (
            <li key={id} className="mk-proto-row">
              <div>
                <p className="mk-proto-skill__name">{pick(c.name, locale)}</p>
                <ReasonChip kind="match" label={pick(c.reasons[0]!.text, locale)} />
              </div>
              <FitMarker
                band={fitBand(c.composite)}
                label={t.fit[fitBand(c.composite)]}
                caption={t.fit.caption}
              />
              <Link
                className="mk-btn mk-btn--secondary mk-btn--sm"
                href={p('employer', 'vacancies', 'v1', 'candidates', id)}
              >
                {t.open}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ) : (
    <EmptyState title={t.shortlistEmpty} body={t.shortlistEmptyBody} />
  );
  const pipeline =
    s.published && ids.includes('c1') ? (
      <ul className="mk-proto-list">
        <li className="mk-proto-row">
          <p className="mk-proto-skill__name">{pick(CANDIDATES[0]!.name, locale)}</p>
          <StatusBadge label={t.status[s.status]} tone={PROVISIONAL_STATUS_TONES[s.status]} />
        </li>
      </ul>
    ) : (
      <EmptyState title={t.pipelineEmpty} />
    );
  return (
    <>
      <h1 className="mk-page-title">{pick(VACANCY.title, locale)}</h1>
      <Tabs
        label={pick(VACANCY.title, locale)}
        selected={tab}
        onSelect={setTab}
        tabs={[
          { id: 'overview', label: t.tabs.overview, content: overview },
          { id: 'shortlist', label: t.tabs.shortlist, content: shortlist, count: ids.length },
          { id: 'pipeline', label: t.tabs.pipeline, content: pipeline },
        ]}
      />
    </>
  );
}

function CandidateFile({
  locale,
  id,
  step,
}: {
  locale: Loc;
  id: string;
  step?: string;
}): ReactNode {
  const t = COPY[locale];
  const p = usePaths(locale);
  const { s, dispatch } = useProto();
  const [notSel, setNotSel] = useState(false);
  const [reason, setReason] = useState<string>();
  const c = [...CANDIDATES, ...POOL].find((x) => x.id === id);
  if (!c || !s.published || s.decisions[id]?.action !== 'approve') {
    return <EmptyState title={t.shortlistEmpty} body={t.shortlistEmptyBody} />;
  }
  const isSeeker = id === 'c1';
  const status = isSeeker ? s.status : 'approved_shared';
  const set = (patch: Partial<ProtoState>) => dispatch({ type: 'set', patch });
  let action: ReactNode = null;
  if (isSeeker) {
    if (status === 'approved_shared' && !s.slotsOffered)
      action = <Button onClick={() => set({ slotsOffered: true })}>{t.proposeSlots}</Button>;
    else if (status === 'approved_shared') action = <InlineAlert tone="info" title={t.slotsSent} />;
    else if (status === 'interview_scheduled')
      action = <Button onClick={() => set({ status: 'interviewed' })}>{t.recordInterview}</Button>;
    else if (status === 'interviewed')
      action = notSel ? (
        <div className="mk-proto-stack">
          <RadioGroup
            legend={t.notSelectedReason}
            name="ns"
            value={reason ?? ''}
            onChange={setReason}
            options={t.notSelectedReasons.map((r) => ({ value: r, label: r }))}
          />
          <Button
            variant="danger"
            disabled={!reason}
            onClick={() => set({ status: 'closed', closedReason: reason ?? null })}
          >
            {t.notSelected}
          </Button>
        </div>
      ) : (
        <div className="mk-actions">
          <Button onClick={() => set({ status: 'offer_issued' })}>{t.issueOffer}</Button>
          <Button variant="secondary" onClick={() => setNotSel(true)}>
            {t.notSelected}
          </Button>
        </div>
      );
    else if (status === 'offer_issued') action = <InlineAlert tone="info" title={t.offerIssued} />;
    else if (status === 'offer_accepted')
      action = (
        <div className="mk-proto-stack">
          <TextField label={t.joiningDate} ltr type="date" defaultValue="2027-01-03" />
          <div className="mk-actions">
            <Button onClick={() => set({ status: 'joined' })}>{t.confirmJoining}</Button>
            <Button
              variant="secondary"
              onClick={() => set({ status: 'closed', closedReason: t.noShow })}
            >
              {t.noShow}
            </Button>
          </div>
        </div>
      );
  }
  return (
    <>
      <h1 className="mk-page-title">{pick(c.name, locale)}</h1>
      <p className="mk-note">{t.minimized}</p>
      <div className="mk-proto-inline">
        <StatusBadge label={t.status[status]} tone={PROVISIONAL_STATUS_TONES[status]} />
        <FitMarker
          band={fitBand(c.composite)}
          label={t.fit[fitBand(c.composite)]}
          caption={t.fit.caption}
        />
      </div>
      {step === undefined && action}
      {c.reasons.map((r, i) => (
        <ReasonCard
          key={i}
          kind={r.kind}
          tag={pick(r.tag, locale)}
          evidence={r.evidence ? pick(r.evidence, locale) : undefined}
        >
          {pick(r.text, locale)}
        </ReasonCard>
      ))}
      <VersionStamp label={t.versions} model="ext-0.3.1" config="score-2026.12-a" />
      <DisclaimerBlock>{t.disclaimer}</DisclaimerBlock>
      <Link href={p('employer', 'vacancies', 'v1')}>{t.back}</Link>
    </>
  );
}
