import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  DisclaimerBlock,
  EvidenceChip,
  FileUpload,
  FitMarker,
  ReadinessIndicator,
  ReasonCard,
  ScoreDisplay,
  VersionStamp,
} from './index.js';

const comps = [{ key: 'core', label: 'المهارات الأساسية', value: 0.9 }];
const fit = { band: 'good' as const, label: 'جيدة', caption: 'الملاءمة' };

describe('domain components (T-02-07)', () => {
  it('disclaimer cannot be dismissed (no buttons inside)', () => {
    render(<DisclaimerBlock>هذه توصية آلية مساندة</DisclaimerBlock>);
    const note = screen.getByRole('note');
    expect(note.querySelector('button')).toBeNull();
  });

  it('reason card isolates dynamic spans and opens evidence', async () => {
    const onOpen = vi.fn();
    const { container } = render(
      <div dir="rtl" lang="ar">
        <ReasonCard
          kind="positive"
          tag="مهارة أساسية"
          evidence={<EvidenceChip label="ورد في سيرتك" onOpen={onOpen} />}
        >
          يجيد <bdi>Excel</bdi>
        </ReasonCard>
      </div>,
    );
    expect(screen.getByText('Excel').tagName).toBe('BDI');
    await userEvent.click(screen.getByRole('button', { name: /ورد في سيرتك/ }));
    expect(onOpen).toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('employer view shows the fit band only; reviewer view shows numbers', () => {
    const { rerender } = render(
      <ScoreDisplay
        audience="employer"
        composite={0.8}
        compositeLabel="الدرجة"
        components={comps}
        fit={fit}
      />,
    );
    expect(screen.queryByText('80')).toBeNull();
    expect(screen.getByRole('img', { name: 'الملاءمة: جيدة' })).toBeInTheDocument();
    rerender(
      <ScoreDisplay
        audience="reviewer"
        composite={0.8}
        compositeLabel="الدرجة"
        components={comps}
        fit={fit}
      />,
    );
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'المهارات الأساسية' })).toHaveAttribute(
      'aria-valuenow',
      '90',
    );
  });

  it('fit marker never relies on colour alone', () => {
    render(<FitMarker band="high" label="عالية" caption="الملاءمة" />);
    expect(screen.getByRole('img')).toHaveAccessibleName('الملاءمة: عالية');
  });

  it('version stamp isolates values LTR', () => {
    render(
      <VersionStamp
        label={(m, c) => (
          <>
            إصدار {m} · إعداد {c}
          </>
        )}
        model="cls-1"
        config="w-2"
      />,
    );
    expect(screen.getByText('cls-1')).toHaveAttribute('dir', 'ltr');
  });

  it('readiness rule is a keyboard disclosure', async () => {
    render(
      <ReadinessIndicator
        state="near"
        label="عرض قريب"
        explanation="ينقص مرشح"
        rule="القاعدة: 2–3"
        ruleButtonLabel="القاعدة"
      />,
    );
    const btn = screen.getByRole('button', { name: 'القاعدة' });
    expect(screen.getByText('القاعدة: 2–3')).not.toBeVisible();
    await userEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('القاعدة: 2–3')).toBeVisible();
  });

  it('upload reports progress politely and offers retry on error', async () => {
    const onRetry = vi.fn();
    const labels = {
      uploading: 'يُرفع',
      scanning: 'يُفحص',
      parsing: 'يُقرأ',
      extracting: 'تُستخلص',
      done: 'اكتمل',
      error: '',
    };
    render(
      <FileUpload
        label="السيرة"
        chooseLabel="اختيار ملف"
        dropLabel="اسحب"
        constraints="PDF"
        accept=".pdf"
        stage="error"
        error="تعذّر قراءة الملف"
        stageLabels={labels}
        retryLabel="إعادة المحاولة"
        replaceLabel="استبدال"
        onFile={() => {}}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('تعذّر قراءة الملف');
    await userEvent.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
