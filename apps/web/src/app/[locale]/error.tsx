'use client';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button, SystemState } from '@makanna/ui';

/** SH-07 generic error: one action (retry) and the server digest as a support reference. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): ReactNode {
  const t = useTranslations('system');
  return (
    <main id="main" className="mk-shell">
      <SystemState
        variant="error"
        title={t('errorTitle')}
        body={t('errorBody')}
        action={<Button onClick={reset}>{t('retry')}</Button>}
        correlationId={error.digest}
        correlationLabel={t('reference')}
      />
    </main>
  );
}
