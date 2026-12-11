import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import {
  Banner,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  InlineAlert,
  Skeleton,
  Toast,
} from './index.js';
import { copy, type Locale } from './copy.js';

const meta: Meta = { title: 'Feedback' };
export default meta;
type Story = StoryObj;
const L = (g: Record<string, unknown>): Locale => (g.locale as Locale) ?? 'ar';

export const Alerts: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <>
        <Banner tone="warning" title={t.illustrative} onDismiss={() => {}} dismissLabel={t.close}>
          {t.illustrativeBody}
        </Banner>
        <InlineAlert tone="info" title={t.infoTitle}>
          {t.infoBody}
        </InlineAlert>
        <InlineAlert tone="success" title={t.saved} />
        <InlineAlert tone="warning" title={t.warnTitle}>
          {t.warnBody}
        </InlineAlert>
        <InlineAlert
          tone="danger"
          title={t.saveFailed}
          action={
            <Button size="sm" variant="secondary">
              {t.retry}
            </Button>
          }
        />
      </>
    );
  },
};

export const Toasts: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <div style={{ display: 'grid', gap: '0.5rem', justifyItems: 'start' }}>
        <Toast message={t.saved} onClose={() => {}} closeLabel={t.close} duration={0} />
        <Toast tone="danger" message={t.saveFailed} onClose={() => {}} closeLabel={t.close} />
      </div>
    );
  },
};

export const States: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    return (
      <>
        <Skeleton label={t.loading} />
        <EmptyState title={t.emptyTitle} body={t.emptyBody} action={<Button>{t.create}</Button>} />
        <ErrorState
          title={t.errorTitle}
          body={t.errorBody}
          action={<Button variant="secondary">{t.retry}</Button>}
        />
      </>
    );
  },
};

export const ConfirmDialog: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button variant="danger" onClick={() => setOpen(true)}>
          {t.withdraw}
        </Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={t.confirmTitle}
          description={t.confirmBody}
          closeLabel={t.close}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                {t.cancel}
              </Button>
              <Button variant="danger" onClick={() => setOpen(false)}>
                {t.withdraw}
              </Button>
            </>
          }
        />
      </>
    );
  },
};

export const FilterDrawer: Story = {
  render: (_, { globals }) => {
    const t = copy[L(globals)];
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {t.filters}
        </Button>
        <Dialog
          variant="drawer"
          open={open}
          onClose={() => setOpen(false)}
          title={t.filters}
          closeLabel={t.close}
        >
          <Skeleton label={t.loading} lines={4} />
        </Dialog>
      </>
    );
  },
};
