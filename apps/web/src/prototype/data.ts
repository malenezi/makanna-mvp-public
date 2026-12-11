/**
 * Synthetic data for the clickable prototype (T-02-11). Every name, company and number is invented;
 * phone numbers use the reserved fictional range +966 50000 xxxx.
 */
export type Loc = 'ar' | 'en';
export interface T2 {
  ar: string;
  en: string;
}
export const pick = (t: T2, l: Loc): string => t[l];

export interface Skill {
  id: string;
  label: T2;
  evidence: T2;
  confidence: 'high' | 'medium' | 'low';
}

export const SEEKER = {
  name: { ar: 'سارة المثال', en: 'Sara Al-Mithal' },
  phone: '+966500000001',
  city: { ar: 'الرياض', en: 'Riyadh' },
};

export const EXTRACTED_SKILLS: Skill[] = [
  {
    id: 'acc',
    label: { ar: 'المحاسبة العامة', en: 'General accounting' },
    evidence: {
      ar: '«محاسبة عامة وإقفال شهري، 4 سنوات»',
      en: '"General accounting and month-end close, 4 years"',
    },
    confidence: 'high',
  },
  {
    id: 'fs',
    label: { ar: 'إعداد القوائم المالية', en: 'Financial statements' },
    evidence: {
      ar: '«إعداد القوائم المالية الربعية»',
      en: '"Prepared quarterly financial statements"',
    },
    confidence: 'high',
  },
  {
    id: 'xls',
    label: { ar: 'جداول البيانات المتقدمة', en: 'Advanced spreadsheets' },
    evidence: { ar: '«جداول محورية ودوال بحث»', en: '"Pivot tables and lookup functions"' },
    confidence: 'medium',
  },
  {
    id: 'vat',
    label: { ar: 'ضريبة القيمة المضافة', en: 'VAT compliance' },
    evidence: { ar: '«متابعة الإقرارات الضريبية»', en: '"Followed up tax returns"' },
    confidence: 'low',
  },
];

export const SKILL_CATALOGUE: Array<{ id: string; label: T2 }> = [
  { id: 'erp', label: { ar: 'أنظمة تخطيط الموارد', en: 'ERP systems' } },
  { id: 'audit', label: { ar: 'التدقيق الداخلي', en: 'Internal audit' } },
  { id: 'payroll', label: { ar: 'إدارة الرواتب', en: 'Payroll' } },
  { id: 'budget', label: { ar: 'إعداد الموازنات', en: 'Budgeting' } },
  { id: 'cs', label: { ar: 'خدمة العملاء', en: 'Customer service' } },
];

export const ESTABLISHMENT = {
  name: { ar: 'شركة النموذج للتجارة', en: 'Al-Namudhaj Trading Co.' },
  activity: { ar: 'تجارة الجملة', en: 'Wholesale trade' },
};

export const VACANCY = {
  id: 'v1',
  title: { ar: 'محاسب', en: 'Accountant' },
  city: { ar: 'الرياض', en: 'Riyadh' },
  description: {
    ar: 'نبحث عن محاسب يتولى القيود اليومية والإقفال الشهري وإعداد القوائم المالية، ويتابع إقرارات ضريبة القيمة المضافة.',
    en: 'We need an accountant to handle daily entries, month-end close and financial statements, and to follow up VAT returns.',
  },
  required: ['acc', 'fs', 'xls'],
  preferred: ['vat', 'erp'],
  occupation: { ar: 'محاسب (241101)', en: 'Accountant (241101)' },
  family: { ar: 'المحاسبة والمالية', en: 'Accounting and finance' },
  level: { ar: 'متوسط الخبرة، 3–5 سنوات', en: 'Mid-level, 3–5 years' },
  context: { ar: 'تجارة الجملة، منشأة متوسطة', en: 'Wholesale trade, medium establishment' },
};

export const ALL_SKILL_LABELS: Record<string, T2> = Object.fromEntries([
  ...EXTRACTED_SKILLS.map((s) => [s.id, s.label] as const),
  ...SKILL_CATALOGUE.map((s) => [s.id, s.label] as const),
]);

export interface Reason {
  kind: 'positive' | 'neutral' | 'missing';
  tag: T2;
  text: T2;
  evidence?: T2;
}

export interface Candidate {
  id: string;
  name: T2;
  initials: string;
  city: T2;
  years: number;
  composite: number;
  components: [number, number, number, number, number];
  reasons: Reason[];
  matched: string[];
  missing: string[];
}

const R = {
  req: { ar: 'مهارة أساسية', en: 'Required skill' },
  pref: { ar: 'مهارة مفضّلة', en: 'Preferred skill' },
  exp: { ar: 'الخبرة', en: 'Experience' },
  gap: { ar: 'فجوة', en: 'Gap' },
};

export const CANDIDATES: Candidate[] = [
  {
    id: 'c1',
    name: SEEKER.name,
    initials: 'س. م.',
    city: { ar: 'الرياض', en: 'Riyadh' },
    years: 4,
    composite: 0.86,
    components: [1, 0.5, 0.82, 0.9, 1],
    matched: ['acc', 'fs', 'xls', 'vat'],
    missing: ['erp'],
    reasons: [
      {
        kind: 'positive',
        tag: R.req,
        text: { ar: 'تملك المهارات الأساسية الثلاث كلها.', en: 'Has all three required skills.' },
        evidence: {
          ar: '«إعداد القوائم المالية الربعية»',
          en: '"Prepared quarterly financial statements"',
        },
      },
      {
        kind: 'positive',
        tag: R.exp,
        text: {
          ar: '4 سنوات في المحاسبة، والمطلوب 3–5.',
          en: '4 years in accounting; 3–5 required.',
        },
      },
      {
        kind: 'neutral',
        tag: R.pref,
        text: { ar: 'تملك مهارة مفضّلة واحدة من اثنتين.', en: 'Has one of two preferred skills.' },
      },
      {
        kind: 'missing',
        tag: R.gap,
        text: {
          ar: 'لم تظهر خبرة بأنظمة تخطيط الموارد.',
          en: 'No experience with ERP systems shown.',
        },
      },
    ],
  },
  {
    id: 'c2',
    name: { ar: 'فهد التجريبي', en: 'Fahd Al-Tajribi' },
    initials: 'ف. ت.',
    city: { ar: 'الرياض', en: 'Riyadh' },
    years: 6,
    composite: 0.81,
    components: [1, 1, 0.74, 0.7, 0.8],
    matched: ['acc', 'fs', 'xls', 'vat', 'erp'],
    missing: [],
    reasons: [
      {
        kind: 'positive',
        tag: R.req,
        text: { ar: 'يملك المهارات الأساسية الثلاث كلها.', en: 'Has all three required skills.' },
      },
      {
        kind: 'positive',
        tag: R.pref,
        text: { ar: 'يملك المهارتين المفضّلتين.', en: 'Has both preferred skills.' },
      },
      {
        kind: 'neutral',
        tag: R.exp,
        text: { ar: '6 سنوات، أعلى من المدى المطلوب.', en: '6 years, above the requested range.' },
      },
    ],
  },
  {
    id: 'c3',
    name: { ar: 'ريم الافتراضي', en: 'Reem Al-Iftiradi' },
    initials: 'ر. ا.',
    city: { ar: 'جدة', en: 'Jeddah' },
    years: 3,
    composite: 0.72,
    components: [0.67, 0.5, 0.78, 0.8, 1],
    matched: ['acc', 'fs', 'vat'],
    missing: ['xls', 'erp'],
    reasons: [
      {
        kind: 'positive',
        tag: R.req,
        text: { ar: 'تملك مهارتين أساسيتين من ثلاث.', en: 'Has two of three required skills.' },
      },
      {
        kind: 'positive',
        tag: R.exp,
        text: { ar: '3 سنوات، ضمن المدى المطلوب.', en: '3 years, within the requested range.' },
      },
      {
        kind: 'missing',
        tag: R.gap,
        text: { ar: 'لم تظهر جداول البيانات المتقدمة.', en: 'Advanced spreadsheets not shown.' },
      },
    ],
  },
  {
    id: 'c4',
    name: { ar: 'خالد النموذجي', en: 'Khalid Al-Namudhaji' },
    initials: 'خ. ن.',
    city: { ar: 'الدمام', en: 'Dammam' },
    years: 2,
    composite: 0.64,
    components: [0.67, 0, 0.7, 0.5, 1],
    matched: ['acc', 'xls'],
    missing: ['fs', 'vat', 'erp'],
    reasons: [
      {
        kind: 'positive',
        tag: R.req,
        text: { ar: 'يملك مهارتين أساسيتين من ثلاث.', en: 'Has two of three required skills.' },
      },
      {
        kind: 'missing',
        tag: R.exp,
        text: { ar: 'سنتان، أقل من المطلوب.', en: '2 years, below the requested range.' },
      },
      {
        kind: 'missing',
        tag: R.gap,
        text: { ar: 'لم يظهر إعداد القوائم المالية.', en: 'Financial statements not shown.' },
      },
    ],
  },
];

export const POOL: Candidate[] = [
  {
    id: 'p1',
    name: { ar: 'لمى المثال', en: 'Lama Al-Mithal' },
    initials: 'ل. م.',
    city: { ar: 'الرياض', en: 'Riyadh' },
    years: 5,
    composite: 0.69,
    components: [0.67, 0.5, 0.72, 0.9, 0.8],
    matched: ['acc', 'fs', 'erp'],
    missing: ['xls', 'vat'],
    reasons: [
      {
        kind: 'positive',
        tag: R.req,
        text: { ar: 'تملك مهارتين أساسيتين من ثلاث.', en: 'Has two of three required skills.' },
      },
      {
        kind: 'positive',
        tag: R.pref,
        text: { ar: 'تملك خبرة بأنظمة تخطيط الموارد.', en: 'Has ERP experience.' },
      },
      {
        kind: 'missing',
        tag: R.gap,
        text: { ar: 'لم تظهر جداول البيانات المتقدمة.', en: 'Advanced spreadsheets not shown.' },
      },
    ],
  },
];

export const QUEUE = [
  {
    id: 'v1',
    title: VACANCY.title,
    establishment: ESTABLISHMENT.name,
    candidates: 4,
    due: { ar: 'اليوم', en: 'Today' },
    badge: 'new' as const,
  },
  {
    id: 'v2',
    title: { ar: 'أخصائي موارد بشرية', en: 'HR specialist' },
    establishment: { ar: 'مؤسسة الافتراض', en: 'Al-Iftirad Est.' },
    candidates: 7,
    due: { ar: 'غدًا', en: 'Tomorrow' },
    badge: 'updated' as const,
  },
];

export const INTERVIEW_SLOTS: T2[] = [
  { ar: 'الأحد 14 ديسمبر 2026، 10:00 ص', en: 'Sun 14 Dec 2026, 10:00 AM' },
  { ar: 'الاثنين 15 ديسمبر 2026، 1:00 م', en: 'Mon 15 Dec 2026, 1:00 PM' },
  { ar: 'الثلاثاء 16 ديسمبر 2026، 11:30 ص', en: 'Tue 16 Dec 2026, 11:30 AM' },
];

export const STATUSES = [
  'matched',
  'approved_shared',
  'interview_scheduled',
  'interviewed',
  'offer_issued',
  'offer_accepted',
  'joined',
  'closed',
] as const;
export type Status = (typeof STATUSES)[number];
