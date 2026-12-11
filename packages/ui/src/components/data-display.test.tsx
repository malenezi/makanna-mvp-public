import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { DataTable, FilterChips, Pagination, StatusBadge, StatusTimeline, Tabs } from './index.js';

describe('data display (T-02-06)', () => {
  it('numeric cells are LTR-isolated; table is axe-clean', async () => {
    const { container } = render(
      <div dir="rtl" lang="ar">
        <DataTable
          caption="وظائف"
          rowKey={(r) => r.id}
          rows={[{ id: 'V-1', n: 12 }]}
          columns={[
            { key: 'id', header: 'الرقم', cell: (r) => r.id, numeric: true },
            { key: 'n', header: 'المرشحون', cell: (r) => r.n, numeric: true },
            { key: 's', header: 'الحالة', cell: () => <StatusBadge label="مغلق" /> },
          ]}
        />
      </div>,
    );
    const cell = screen.getByRole('cell', { name: 'V-1' });
    expect(within(cell).getByText('V-1').closest('bdi')).toHaveAttribute('dir', 'ltr');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('tabs: ArrowLeft moves forward in RTL', async () => {
    const user = userEvent.setup();
    function T() {
      const [s, setS] = useState('a');
      return (
        <div dir="rtl">
          <Tabs
            label="حالات"
            selected={s}
            onSelect={setS}
            tabs={[
              { id: 'a', label: 'نشطة', content: 'A' },
              { id: 'b', label: 'مسودات', content: 'B' },
            ]}
          />
        </div>
      );
    }
    render(<T />);
    await user.click(screen.getByRole('tab', { name: 'نشطة' }));
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'مسودات' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('B');
  });

  it('filter chips are removable and named', async () => {
    const onRemove = vi.fn();
    render(
      <FilterChips
        label="عوامل"
        chips={[{ id: 'c', label: 'الرياض' }]}
        onRemove={onRemove}
        removeLabel={(c) => `إزالة ${c}`}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'إزالة الرياض' }));
    expect(onRemove).toHaveBeenCalledWith('c');
  });

  it('timeline marks the current step', () => {
    render(
      <StatusTimeline
        label="مسار"
        items={[
          { id: '1', title: 'طابقه النظام', state: 'done' },
          { id: '2', title: 'مقابلة', state: 'current' },
        ]}
      />,
    );
    expect(screen.getByText('مقابلة').closest('li')).toHaveAttribute('aria-current', 'step');
  });

  it('pagination disables previous on the first page and marks the current page', () => {
    render(
      <Pagination
        label="الصفحات"
        page={1}
        pageCount={5}
        onPage={() => {}}
        prevLabel="السابق"
        nextLabel="التالي"
        pageLabel={(n) => `الصفحة ${n}`}
      />,
    );
    expect(screen.getByRole('button', { name: /السابق/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'الصفحة 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
