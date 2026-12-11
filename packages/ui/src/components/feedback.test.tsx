import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Button, Dialog, EmptyState, ErrorState, InlineAlert, Skeleton, Toast } from './index.js';

describe('feedback (T-02-05)', () => {
  it('alerts use status for information and alert for errors; no axe violations', async () => {
    const { container } = render(
      <div dir="rtl" lang="ar">
        <InlineAlert tone="info" title="المراجعة قبل النشر" />
        <InlineAlert tone="danger" title="تعذّر حفظ التغييرات" />
        <Skeleton label="جارٍ التحميل" />
        <EmptyState title="لا وظائف بعد" />
        <ErrorState title="تعذّر تحميل القائمة" />
      </div>,
    );
    expect(screen.getAllByRole('status').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('success toast auto-closes; error toast stays', () => {
    vi.useFakeTimers();
    const ok = vi.fn();
    const err = vi.fn();
    render(
      <>
        <Toast message="حُفظت التغييرات" onClose={ok} closeLabel="إغلاق" duration={3000} />
        <Toast
          tone="danger"
          message="تعذّر الحفظ"
          onClose={err}
          closeLabel="إغلاق"
          duration={3000}
        />
      </>,
    );
    act(() => vi.advanceTimersByTime(3500));
    expect(ok).toHaveBeenCalledOnce();
    expect(err).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('dialog moves focus inside, closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup();
    function D() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>سحب الوظيفة</Button>
          <Dialog open={open} onClose={() => setOpen(false)} title="تأكيد السحب" closeLabel="إغلاق">
            <p>نص</p>
          </Dialog>
        </>
      );
    }
    render(<D />);
    const opener = screen.getByRole('button', { name: 'سحب الوظيفة' });
    await user.click(opener);
    expect(screen.getByRole('button', { name: 'إغلاق' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });
});
