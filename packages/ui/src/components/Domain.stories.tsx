import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import {
  ApprovedByLine,
  ClassificationCard,
  DisclaimerBlock,
  EvidenceChip,
  FileUpload,
  ReadinessIndicator,
  ReasonCard,
  ReasonChip,
  ScoreDisplay,
  StageTrack,
  VersionStamp,
  type UploadStage,
} from './index.js';
import type { Locale } from './copy.js';

const meta: Meta = { title: 'Domain' };
export default meta;
type Story = StoryObj;
const L = (g: Record<string, unknown>): Locale => (g.locale as Locale) ?? 'ar';

/* Synthetic, illustrative content only. */
const T = {
  ar: {
    tagCore: 'مهارة أساسية',
    tagExp: 'الخبرة',
    tagGap: 'فجوة',
    r1: (
      <>
        يجيد <bdi>إعداد القوائم المالية</bdi> المطلوب في الوظيفة.
      </>
    ),
    r2: (
      <>
        خبرته <bdi>6 سنوات</bdi> والمطلوب <bdi>5 سنوات</bdi> على الأقل.
      </>
    ),
    r3: (
      <>
        لم ترد في سيرته مهارة <bdi>SAP</bdi> المفضّلة.
      </>
    ),
    ev: 'ورد في سيرتك: «أعددت القوائم المالية الربعية»',
    disclaimer:
      'هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة.',
    composite: 'الدرجة المركّبة',
    comps: ['المهارات الأساسية', 'المهارات المفضّلة', 'الخبرة', 'المؤهل', 'الموقع'],
    fit: 'الملاءمة',
    high: 'عالية',
    good: 'جيدة',
    version: (m: React.ReactNode, c: React.ReactNode) => (
      <>
        إصدار النموذج {m} · إعداد الترجيح {c}
      </>
    ),
    ready: 'عرض جاهز',
    near: 'عرض قريب',
    gap: 'فجوة عرض',
    readyText: 'لدى المنشأة 4 مرشحين معتمدين على الأقل.',
    nearText: 'ينقص مرشح واحد لاكتمال العرض.',
    gapText: 'لا يكفي العرض الحالي، ويُراجع تصنيف الوظيفة.',
    rule: 'القاعدة',
    ruleText: 'جاهز: 4 مرشحين معتمدين فأكثر. قريب: 2–3. فجوة: أقل من 2.',
    classTitle: 'تصنيف الوظيفة',
    axes: [
      ['المهنة', 'محاسب'],
      ['الفئة', 'المالية والمحاسبة'],
      ['المستوى', 'متوسط'],
      ['نوع الدوام', 'كامل'],
    ],
    suggested: 'اقترحه النظام',
    confirmed: 'أكّدتَه',
    loc: 'وظيفة مستهدفة بالتوطين',
    locNote: 'ضمن قائمة المهن المستهدفة',
    locSrc: 'مصدر مرجعي',
    approved: (
      <>
        اعتمدها المختص <bdi>سارة المثال</bdi>، مختص المنصة، <bdi>2026-12-03</bdi>
      </>
    ),
    stages: ['التصنيف', 'المطابقة', 'المراجعة', 'المقابلات', 'القرار'],
    track: 'مراحل الوظيفة',
    upload: 'السيرة الذاتية',
    choose: 'اختيار ملف',
    drop: 'اسحب الملف إلى هنا أو',
    constraints: 'PDF أو DOCX، حتى 5 ميجابايت.',
    stagesUp: {
      uploading: 'يُرفع الملف…',
      scanning: 'يُفحص الملف…',
      parsing: 'يُقرأ الملف…',
      extracting: 'تُستخلص المهارات من سيرتك…',
      done: 'اكتملت قراءة سيرتك.',
      error: '',
    },
    err: 'تعذّر قراءة الملف. ارفع نسخة PDF أوضح.',
    retry: 'إعادة المحاولة',
    replace: 'استبدال الملف',
  },
  en: {
    tagCore: 'Core skill',
    tagExp: 'Experience',
    tagGap: 'Gap',
    r1: (
      <>
        Has <bdi>financial statement preparation</bdi>, required for this vacancy.
      </>
    ),
    r2: (
      <>
        <bdi>6 years</bdi> of experience; at least <bdi>5 years</bdi> required.
      </>
    ),
    r3: (
      <>
        The preferred skill <bdi>SAP</bdi> does not appear in the CV.
      </>
    ),
    ev: 'From your CV: "Prepared quarterly financial statements"',
    disclaimer:
      'This is an assistive automated recommendation, not an acceptance or hiring decision. Nominations follow the approved human procedures.',
    composite: 'Composite score',
    comps: ['Core skills', 'Preferred skills', 'Experience', 'Qualification', 'Location'],
    fit: 'Fit',
    high: 'High',
    good: 'Good',
    version: (m: React.ReactNode, c: React.ReactNode) => (
      <>
        Model {m} · Scoring config {c}
      </>
    ),
    ready: 'Ready supply',
    near: 'Near supply',
    gap: 'Supply gap',
    readyText: 'At least 4 approved candidates are available.',
    nearText: 'One more candidate completes the supply.',
    gapText: 'Supply is not enough; the vacancy classification is being reviewed.',
    rule: 'Rule',
    ruleText: 'Ready: 4 or more approved candidates. Near: 2–3. Gap: fewer than 2.',
    classTitle: 'Vacancy classification',
    axes: [
      ['Occupation', 'Accountant'],
      ['Family', 'Finance and accounting'],
      ['Level', 'Mid'],
      ['Work type', 'Full time'],
    ],
    suggested: 'Suggested by the system',
    confirmed: 'Confirmed by you',
    loc: 'Saudization target role',
    locNote: 'On the target occupations list',
    locSrc: 'Reference source',
    approved: (
      <>
        Approved by specialist <bdi>Sara Al-Mithal</bdi>, platform specialist, <bdi>2026-12-03</bdi>
      </>
    ),
    stages: ['Classification', 'Matching', 'Review', 'Interviews', 'Decision'],
    track: 'Vacancy stages',
    upload: 'CV',
    choose: 'Choose file',
    drop: 'Drag the file here or',
    constraints: 'PDF or DOCX, up to 5 MB.',
    stagesUp: {
      uploading: 'Uploading…',
      scanning: 'Checking the file…',
      parsing: 'Reading the file…',
      extracting: 'Extracting skills from your CV…',
      done: 'Your CV has been read.',
      error: '',
    },
    err: "We couldn't read the file. Upload a clearer PDF.",
    retry: 'Try again',
    replace: 'Replace file',
  },
};

export const Reasons: Story = {
  render: (_, { globals }) => {
    const t = T[L(globals)];
    return (
      <>
        <ReasonCard
          kind="positive"
          tag={t.tagCore}
          evidence={<EvidenceChip label={t.ev} onOpen={() => {}} />}
        >
          {t.r1}
        </ReasonCard>
        <ReasonCard kind="neutral" tag={t.tagExp}>
          {t.r2}
        </ReasonCard>
        <ReasonCard kind="missing" tag={t.tagGap}>
          {t.r3}
        </ReasonCard>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <ReasonChip kind="match" label="Excel" />
          <ReasonChip
            kind="match"
            label={L(globals) === 'ar' ? 'القوائم المالية' : 'Financial statements'}
          />
          <ReasonChip kind="gap" label="SAP" />
        </div>
        <DisclaimerBlock>{t.disclaimer}</DisclaimerBlock>
      </>
    );
  },
};

export const Scores: Story = {
  render: (_, { globals }) => {
    const t = T[L(globals)];
    const comps = t.comps.map((label, i) => ({
      key: String(i),
      label,
      value: [0.92, 0.4, 0.85, 1, 0.7][i] ?? 0,
    }));
    const version = <VersionStamp label={t.version} model="cls-2026.12.1" config="w-0.3" />;
    return (
      <>
        <ScoreDisplay
          audience="reviewer"
          composite={0.81}
          compositeLabel={t.composite}
          components={comps}
          fit={{ band: 'high', label: t.high, caption: t.fit }}
          version={version}
        />
        <ScoreDisplay
          audience="employer"
          composite={0.81}
          compositeLabel={t.composite}
          components={comps}
          fit={{ band: 'good', label: t.good, caption: t.fit }}
          version={version}
        />
      </>
    );
  },
};

export const ReadinessAndClassification: Story = {
  render: (_, { globals }) => {
    const t = T[L(globals)];
    return (
      <>
        <ReadinessIndicator
          state="ready"
          label={t.ready}
          explanation={t.readyText}
          rule={t.ruleText}
          ruleButtonLabel={t.rule}
        />
        <ReadinessIndicator
          state="near"
          label={t.near}
          explanation={t.nearText}
          rule={t.ruleText}
          ruleButtonLabel={t.rule}
        />
        <ReadinessIndicator
          state="gap"
          label={t.gap}
          explanation={t.gapText}
          rule={t.ruleText}
          ruleButtonLabel={t.rule}
        />
        <ClassificationCard
          title={t.classTitle}
          originLabels={{ suggested: t.suggested, confirmed: t.confirmed }}
          axes={t.axes.map(([label, value], i) => ({
            key: String(i),
            label: label ?? '',
            value: value ?? '',
            origin: i < 2 ? 'confirmed' : 'suggested',
          }))}
          localization={{ label: t.loc, note: t.locNote, source: t.locSrc, date: '2026-11-30' }}
        />
      </>
    );
  },
};

export const VacancyFileParts: Story = {
  render: (_, { globals }) => {
    const t = T[L(globals)];
    return (
      <>
        <StageTrack label={t.track} stages={t.stages} current={2} />
        <ApprovedByLine>{t.approved}</ApprovedByLine>
      </>
    );
  },
};

export const Upload: Story = {
  render: (_, { globals }) => {
    const t = T[L(globals)];
    const common = {
      label: t.upload,
      chooseLabel: t.choose,
      dropLabel: t.drop,
      constraints: t.constraints,
      accept: '.pdf,.docx',
      stageLabels: t.stagesUp,
      retryLabel: t.retry,
      replaceLabel: t.replace,
      onRetry: () => {},
    };
    const [stage, setStage] = useState<UploadStage>('idle');
    return (
      <>
        <FileUpload {...common} stage={stage} onFile={() => setStage('scanning')} />
        <FileUpload
          {...common}
          stage="extracting"
          fileName="cv-synthetic-001.pdf"
          onFile={() => {}}
        />
        <FileUpload
          {...common}
          stage="error"
          fileName="cv-synthetic-002.pdf"
          error={t.err}
          onFile={() => {}}
        />
      </>
    );
  },
};
