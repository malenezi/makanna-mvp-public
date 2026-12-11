import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import {
  DataTable,
  FilterChips,
  Pagination,
  PROVISIONAL_STATUS_TONES,
  StatusBadge,
  StatusTimeline,
  Stepper,
  Tabs,
} from './index.js';
import type { Locale } from './copy.js';

const meta: Meta = { title: 'Data display' };
export default meta;
type Story = StoryObj;
const L = (g: Record<string, unknown>): Locale => (g.locale as Locale) ?? 'ar';

/** Labels come from the message catalogue in the app; the status set itself is provisional (OD-03). */
const STATUS: Record<Locale, Record<string, string>> = {
  ar: {
    matched: 'بانتظار المراجعة',
    approved_shared: 'معتمد ومُرسل',
    interview_scheduled: 'مقابلة مجدولة',
    interviewed: 'أُجريت المقابلة',
    offer_issued: 'عرض مُرسل',
    offer_accepted: 'عرض مقبول',
    joined: 'باشر العمل',
    closed: 'مغلق',
  },
  en: {
    matched: 'Pending review',
    approved_shared: 'Approved and shared',
    interview_scheduled: 'Interview scheduled',
    interviewed: 'Interviewed',
    offer_issued: 'Offer issued',
    offer_accepted: 'Offer accepted',
    joined: 'Joined',
    closed: 'Closed',
  },
};

const ROWS = [
  {
    id: 'V-2026-0042',
    title: { ar: 'محاسب', en: 'Accountant' },
    city: { ar: 'الرياض', en: 'Riyadh' },
    candidates: 12,
    status: 'approved_shared',
  },
  {
    id: 'V-2026-0043',
    title: { ar: 'أخصائي موارد بشرية', en: 'HR specialist' },
    city: { ar: 'جدة', en: 'Jeddah' },
    candidates: 3,
    status: 'interview_scheduled',
  },
  {
    id: 'V-2026-0044',
    title: { ar: 'محلل بيانات', en: 'Data analyst' },
    city: { ar: 'الدمام', en: 'Dammam' },
    candidates: 0,
    status: 'matched',
  },
];

export const StatusBadges: Story = {
  render: (_, { globals }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
      {Object.entries(STATUS[L(globals)]).map(([k, v]) => (
        <StatusBadge key={k} label={v} tone={PROVISIONAL_STATUS_TONES[k]} />
      ))}
    </div>
  ),
};

export const Table: Story = {
  render: (_, { globals }) => {
    const l = L(globals);
    const ar = l === 'ar';
    return (
      <DataTable
        caption={ar ? 'وظائف المنشأة' : 'Establishment vacancies'}
        rowKey={(r) => r.id}
        rows={ROWS}
        columns={[
          { key: 'id', header: ar ? 'الرقم' : 'ID', cell: (r) => r.id, numeric: true },
          { key: 'title', header: ar ? 'المسمى' : 'Title', cell: (r) => r.title[l] },
          { key: 'city', header: ar ? 'المدينة' : 'City', cell: (r) => r.city[l] },
          {
            key: 'n',
            header: ar ? 'المرشحون' : 'Candidates',
            cell: (r) => r.candidates,
            numeric: true,
          },
          {
            key: 's',
            header: ar ? 'الحالة' : 'Status',
            cell: (r) => (
              <StatusBadge
                label={STATUS[l][r.status] ?? r.status}
                tone={PROVISIONAL_STATUS_TONES[r.status]}
              />
            ),
          },
        ]}
      />
    );
  },
};

export const TabsAndChips: Story = {
  render: (_, { globals }) => {
    const ar = L(globals) === 'ar';
    const [tab, setTab] = useState('active');
    const [chips, setChips] = useState([
      { id: 'city', label: ar ? 'المدينة: الرياض' : 'City: Riyadh' },
      { id: 'family', label: ar ? 'الفئة: المالية' : 'Family: Finance' },
    ]);
    return (
      <>
        <FilterChips
          label={ar ? 'عوامل التصفية المطبّقة' : 'Applied filters'}
          chips={chips}
          onRemove={(id) => setChips((c) => c.filter((x) => x.id !== id))}
          removeLabel={(c) => (ar ? `إزالة ${c}` : `Remove ${c}`)}
          onClearAll={() => setChips([])}
          clearAllLabel={ar ? 'مسح الكل' : 'Clear all'}
        />
        <Tabs
          label={ar ? 'حالة الوظائف' : 'Vacancy status'}
          selected={tab}
          onSelect={setTab}
          tabs={[
            {
              id: 'active',
              label: ar ? 'نشطة' : 'Active',
              count: 2,
              content: <p>{ar ? 'وظيفتان نشطتان' : 'Two active vacancies'}</p>,
            },
            {
              id: 'draft',
              label: ar ? 'مسودات' : 'Drafts',
              count: 1,
              content: <p>{ar ? 'مسودة واحدة' : 'One draft'}</p>,
            },
            { id: 'closed', label: ar ? 'مغلقة' : 'Closed', count: 0, content: <p>—</p> },
          ]}
        />
      </>
    );
  },
};

export const TimelineStepperPagination: Story = {
  render: (_, { globals }) => {
    const ar = L(globals) === 'ar';
    const [page, setPage] = useState(3);
    return (
      <>
        <Stepper
          label={ar ? 'خطوات إنشاء الوظيفة' : 'Vacancy steps'}
          steps={
            ar
              ? ['البيانات', 'المهارات', 'المراجعة', 'النشر']
              : ['Details', 'Skills', 'Review', 'Publish']
          }
          current={2}
          stepOf={(n, t) => (ar ? `الخطوة ${n} من ${t}` : `Step ${n} of ${t}`)}
        />
        <StatusTimeline
          label={ar ? 'مسار الترشيح' : 'Candidacy timeline'}
          items={[
            {
              id: '1',
              title: ar ? 'طابقه النظام' : 'Matched by the system',
              when: '2026-12-01',
              state: 'done',
            },
            {
              id: '2',
              title: ar ? 'اعتمده المختص' : 'Approved by the specialist',
              when: '2026-12-03',
              by: ar ? 'سارة المثال' : 'Sara Al-Mithal',
              state: 'done',
            },
            {
              id: '3',
              title: ar ? 'مقابلة مجدولة' : 'Interview scheduled',
              when: '2026-12-14',
              state: 'current',
            },
            { id: '4', title: ar ? 'العرض' : 'Offer', state: 'upcoming' },
          ]}
        />
        <Pagination
          label={ar ? 'الصفحات' : 'Pages'}
          page={page}
          pageCount={9}
          onPage={setPage}
          prevLabel={ar ? 'السابق' : 'Previous'}
          nextLabel={ar ? 'التالي' : 'Next'}
          pageLabel={(n) => (ar ? `الصفحة ${n}` : `Page ${n}`)}
        />
      </>
    );
  },
};
