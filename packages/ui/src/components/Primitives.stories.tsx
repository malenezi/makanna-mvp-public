import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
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
import { copy, jobOptions, type Locale } from './copy.js';

const meta: Meta = { title: 'Primitives' };
export default meta;
type Story = StoryObj<{ locale: Locale }>;
const L = (g: Record<string, unknown>): Locale => (g.locale as Locale) ?? 'ar';

/** Seven states: default, hover/active (interactive), focus (keyboard), disabled, loading, error. */
export const Buttons: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
        <Button>{t.save}</Button>
        <Button variant="secondary">{t.cancel}</Button>
        <Button variant="ghost">{t.help}</Button>
        <Button variant="danger">{t.delete}</Button>
        <Button disabled>{t.save}</Button>
        <Button loading>{t.submit}</Button>
        <Button size="sm">{t.save}</Button>
        <Link href="#">{t.help}</Link>
      </div>
    );
  },
};

export const TextFields: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <>
        <TextField
          label={t.phone}
          hint={t.phoneHint}
          ltr
          inputMode="tel"
          required
          defaultValue="+966500000123"
        />
        <TextField
          label={t.email}
          ltr
          type="email"
          error={t.emailError}
          defaultValue="name@example"
        />
        <TextField label={t.email} ltr disabled />
      </>
    );
  },
};

export const Otp: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const [v, setV] = useState('12');
    return <OtpInput label={t.otp} value={v} onChange={setV} digitLabel={t.digit} />;
  },
};

export const Choices: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const [type, setType] = useState('f');
    const [on, setOn] = useState(true);
    return (
      <>
        <Checkbox label={t.terms} hint={t.termsHint} />
        <Checkbox label={t.terms} disabled />
        <RadioGroup
          legend={t.workType}
          name="type"
          value={type}
          onChange={setType}
          options={[
            { value: 'f', label: t.full },
            { value: 'p', label: t.part },
            { value: 'r', label: t.remote, disabled: true },
          ]}
        />
        <Switch label={t.notify} checked={on} onChange={setOn} />
        <Switch label={t.notify} checked={false} onChange={() => {}} disabled />
      </>
    );
  },
};

export const ComboboxSearch: Story = {
  render: (_, { globals }) => {
    const l = L(globals);
    const t = copy[l];
    const [v, setV] = useState<string | null>(null);
    return (
      <Combobox
        label={t.job}
        hint={t.jobHint}
        options={jobOptions(l)}
        value={v}
        onChange={setV}
        emptyText={t.empty}
      />
    );
  },
};

/*
 * T-02-04 state coverage (doc 10 §7: default, hover, focus, disabled, loading, error, success).
 * Static states are below. Hover, focus and active are captured by the visual suite on
 * InteractionTargets (real pointer and keyboard), so no state is faked with CSS classes.
 * Not applicable by design (see docs/evidence/MS-1/component-states.md): error/success on
 * buttons and links, loading on choices and switches, success on choices, switches and combobox.
 */
const col = { display: 'grid', gap: '1rem', maxInlineSize: '22rem' } as const;
const row = { display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' } as const;

export const ButtonStates: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <div style={col}>
        {(['primary', 'secondary', 'ghost', 'danger'] as const).map((v) => (
          <div key={v} style={row}>
            <Button variant={v}>{v === 'danger' ? t.delete : t.save}</Button>
            <Button variant={v} disabled>
              {v === 'danger' ? t.delete : t.save}
            </Button>
            <Button variant={v} loading>
              {t.submit}
            </Button>
          </div>
        ))}
      </div>
    );
  },
};

export const TextFieldStates: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <div style={col}>
        <TextField label={t.cr} hint={t.crHint} ltr inputMode="numeric" />
        <TextField label={t.cr} hint={t.crHint} ltr defaultValue="7000000001" loading />
        <TextField label={t.cr} ltr defaultValue="7000000001" success={t.crValid} />
        <TextField label={t.email} ltr type="email" defaultValue="name@" error={t.emailError} />
        <TextField label={t.email} ltr disabled defaultValue="sara@example.test" />
      </div>
    );
  },
};

export const OtpStates: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const none = (): void => {};
    return (
      <div style={col}>
        <OtpInput label={t.otp} value="" onChange={none} digitLabel={t.digit} />
        <OtpInput
          label={t.otp}
          value="123456"
          onChange={none}
          digitLabel={t.digit}
          loadingText={t.otpChecking}
        />
        <OtpInput
          label={t.otp}
          value="123456"
          onChange={none}
          digitLabel={t.digit}
          success={t.otpOk}
        />
        <OtpInput
          label={t.otp}
          value="123450"
          onChange={none}
          digitLabel={t.digit}
          error={t.otpError}
        />
        <OtpInput label={t.otp} value="" onChange={none} digitLabel={t.digit} disabled />
      </div>
    );
  },
};

export const ChoiceStates: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const none = (): void => {};
    return (
      <div style={col}>
        <Checkbox label={t.terms} />
        <Checkbox label={t.terms} defaultChecked />
        <Checkbox label={t.terms} error={t.termsError} />
        <Checkbox label={t.terms} disabled />
        <Checkbox label={t.terms} disabled defaultChecked />
        <RadioGroup
          legend={t.workType}
          name="type-error"
          value=""
          onChange={none}
          error={t.workTypeError}
          options={[
            { value: 'f', label: t.full },
            { value: 'p', label: t.part },
          ]}
        />
        <div style={row}>
          <Switch label={t.notify} checked={false} onChange={none} />
          <Switch label={t.notify} checked onChange={none} />
        </div>
        <div style={row}>
          <Switch label={t.notify} checked={false} onChange={none} disabled />
          <Switch label={t.notify} checked onChange={none} disabled />
        </div>
      </div>
    );
  },
};

export const ComboboxStates: Story = {
  render: (_, { globals }) => {
    const l = L(globals);
    const t = copy[l];
    const none = (): void => {};
    const opts = jobOptions(l);
    return (
      <div style={col}>
        <Combobox
          label={t.job}
          hint={t.jobHint}
          options={opts}
          value={null}
          onChange={none}
          emptyText={t.empty}
        />
        <Combobox
          label={t.job}
          options={opts}
          value={opts[0]!.value}
          onChange={none}
          emptyText={t.empty}
        />
        <Combobox
          label={t.job}
          options={opts}
          value={null}
          onChange={none}
          emptyText={t.empty}
          error={t.jobError}
        />
        <Combobox
          label={t.job}
          options={opts}
          value={null}
          onChange={none}
          emptyText={t.empty}
          disabled
        />
      </div>
    );
  },
};

/** One of each control, tagged for the visual suite's hover, focus and active captures. */
export const InteractionTargets: Story = {
  render: (_, { globals }) => {
    const l = L(globals);
    const t = copy[l];
    const none = (): void => {};
    const [otp, setOtp] = useState('');
    const target = (name: string, el: ReactNode): ReactNode => (
      // Fixed width so capture size does not depend on glyph widths, which differ by a pixel
      // between Chromium builds.
      <div
        data-state-target={name}
        style={{ padding: '0.5rem', inlineSize: '22rem', boxSizing: 'border-box' }}
      >
        {el}
      </div>
    );
    return (
      <div style={col}>
        {target('btn-primary', <Button>{t.save}</Button>)}
        {target('btn-secondary', <Button variant="secondary">{t.cancel}</Button>)}
        {target('btn-ghost', <Button variant="ghost">{t.help}</Button>)}
        {target('btn-danger', <Button variant="danger">{t.delete}</Button>)}
        {target('link', <Link href="#">{t.help}</Link>)}
        {target('textfield', <TextField label={t.phone} ltr inputMode="tel" />)}
        {target(
          'otp',
          <OtpInput label={t.otp} value={otp} onChange={setOtp} digitLabel={t.digit} />,
        )}
        {target(
          'combobox',
          <Combobox
            label={t.job}
            options={jobOptions(l)}
            value={null}
            onChange={none}
            emptyText={t.empty}
          />,
        )}
        {/* Short label: long Latin text varies by a few pixels between Chromium builds. */}
        {target('checkbox', <Checkbox label={t.agree} />)}
        {target(
          'radio',
          <RadioGroup
            legend={t.workType}
            name="type-target"
            options={[
              { value: 'f', label: t.full },
              { value: 'p', label: t.part },
            ]}
          />,
        )}
        {target('switch', <Switch label={t.notify} checked={false} onChange={none} />)}
      </div>
    );
  },
};
