import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  Button,
  Checkbox,
  Combobox,
  Link,
  OtpInput,
  RadioGroup,
  Switch,
  TextField,
} from './index.js';

const OPTIONS = [
  { value: 'pm', label: 'إدارة المشاريع' },
  { value: 'acc', label: 'المحاسبة' },
  { value: 'hosp', label: 'إدارة مستشفى' },
];

function Gallery({ dir }: { dir: 'rtl' | 'ltr' }) {
  const [otp, setOtp] = useState('');
  const [on, setOn] = useState(false);
  const [job, setJob] = useState<string | null>(null);
  return (
    <main dir={dir} lang={dir === 'rtl' ? 'ar' : 'en'}>
      <Button>حفظ</Button>
      <Button variant="secondary" disabled>
        إلغاء
      </Button>
      <Button loading>إرسال</Button>
      <Link href="/help">المساعدة</Link>
      <TextField label="رقم الجوال" hint="أدخل رقم جوالك" ltr inputMode="tel" required />
      <TextField label="البريد" error="تعذّر التحقق من البريد" />
      <OtpInput
        label="رمز التحقق"
        value={otp}
        onChange={setOtp}
        digitLabel={(p, t) => `الرقم ${p} من ${t}`}
      />
      <Checkbox label="أوافق على الشروط" />
      <RadioGroup
        legend="نوع الدوام"
        name="type"
        options={[
          { value: 'f', label: 'كامل' },
          { value: 'p', label: 'جزئي' },
        ]}
      />
      <Switch label="إشعارات البريد" checked={on} onChange={setOn} />
      <Combobox
        label="المسمى الوظيفي"
        options={OPTIONS}
        value={job}
        onChange={setJob}
        emptyText="لا نتائج مطابقة"
      />
    </main>
  );
}

describe('primitives (T-02-04)', () => {
  it.each(['rtl', 'ltr'] as const)('gallery has no axe violations (%s)', async (dir) => {
    const { container } = render(<Gallery dir={dir} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('loading button is busy, disabled and keeps its label', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        حفظ
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'حفظ' });
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toBeDisabled();
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('text field wires hint and error to the input', () => {
    render(<TextField label="البريد" hint="أدخل بريدك" error="تعذّر التحقق" />);
    const input = screen.getByLabelText('البريد');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('أدخل بريدك تعذّر التحقق');
  });

  it('phone field is LTR inside RTL pages', () => {
    render(
      <div dir="rtl">
        <TextField label="رقم الجوال" ltr />
      </div>,
    );
    expect(screen.getByLabelText('رقم الجوال')).toHaveAttribute('dir', 'ltr');
  });

  it('OTP accepts typing, auto-advances and handles paste', async () => {
    const user = userEvent.setup();
    function Otp() {
      const [v, setV] = useState('');
      return (
        <>
          <OtpInput
            label="رمز التحقق"
            value={v}
            onChange={setV}
            digitLabel={(p, t) => `الرقم ${p} من ${t}`}
          />
          <output>{v}</output>
        </>
      );
    }
    render(<Otp />);
    await user.click(screen.getByLabelText('الرقم 1 من 6'));
    await user.keyboard('12');
    expect(screen.getByLabelText('الرقم 3 من 6')).toHaveFocus();
    await user.click(screen.getByLabelText('الرقم 1 من 6'));
    await user.paste('987654');
    expect(screen.getByRole('status')).toHaveTextContent('987654');
  });

  it('switch toggles aria-checked', async () => {
    function S() {
      const [on, setOn] = useState(false);
      return <Switch label="إشعارات" checked={on} onChange={setOn} />;
    }
    render(<S />);
    const sw = screen.getByRole('switch', { name: 'إشعارات' });
    await userEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('combobox filters with Arabic normalization and selects by keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox
        label="المسمى"
        options={OPTIONS}
        value={null}
        onChange={onChange}
        emptyText="لا نتائج مطابقة"
      />,
    );
    const box = screen.getByRole('combobox', { name: 'المسمى' });
    await user.type(box, 'اداره');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'إدارة المشاريع',
      'إدارة مستشفى',
    ]);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('hosp');
  });

  it('combobox shows the empty text', async () => {
    render(
      <Combobox
        label="المسمى"
        options={OPTIONS}
        value={null}
        onChange={() => {}}
        emptyText="لا نتائج مطابقة"
      />,
    );
    await userEvent.type(screen.getByRole('combobox'), 'طيار');
    expect(screen.getByText('لا نتائج مطابقة')).toBeInTheDocument();
  });
});

describe('state coverage (T-02-04)', () => {
  it('text field: success is announced politely; loading marks the input busy', () => {
    const { rerender } = render(<TextField label="CR" success="Number verified" />);
    expect(screen.getByRole('status')).toHaveTextContent('Number verified');
    expect(screen.getByLabelText('CR')).toHaveAccessibleDescription(/Number verified/);
    rerender(<TextField label="CR" loading />);
    expect(screen.getByLabelText('CR')).toHaveAttribute('aria-busy', 'true');
  });

  it('text field: error wins over success', () => {
    render(<TextField label="CR" success="ok" error="bad" />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('bad');
  });

  it('otp: verifying locks the boxes; success and error are announced', () => {
    const none = (): void => {};
    const d = (p: number, t: number): string => `Digit ${p} of ${t}`;
    const { rerender } = render(
      <OtpInput
        label="Code"
        value="123456"
        onChange={none}
        digitLabel={d}
        loadingText="Checking"
      />,
    );
    expect(screen.getByLabelText('Digit 1 of 6')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Checking');
    rerender(
      <OtpInput label="Code" value="123456" onChange={none} digitLabel={d} success="Verified" />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Verified');
  });

  it('checkbox and radio group errors are linked to the controls', () => {
    render(
      <>
        <Checkbox label="Terms" error="Agree to continue" />
        <RadioGroup
          legend="Type"
          name="t"
          error="Choose one"
          options={[{ value: 'a', label: 'A' }]}
        />
      </>,
    );
    const box = screen.getByLabelText('Terms');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription('Agree to continue');
    expect(screen.getByRole('group', { name: 'Type' })).toHaveAccessibleDescription('Choose one');
    expect(screen.getByLabelText('A')).toHaveAttribute('aria-invalid', 'true');
  });

  it('combobox can be disabled', () => {
    render(
      <Combobox
        label="Job"
        options={[]}
        value={null}
        onChange={() => {}}
        emptyText="None"
        disabled
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Job' })).toBeDisabled();
  });
});
