import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { SystemState, type SystemStateVariant } from '@makanna/ui';

type ServerVariant = Exclude<SystemStateVariant, 'error'>;
// Sign-in (SH-02) arrives with auth in MS-2; until then every action returns to the landing page.
const KEYS: Record<ServerVariant, { prefix: string; action: 'signIn' | 'home' | 'retry' }> = {
  'session-expired': { prefix: 'expired', action: 'signIn' },
  denied: { prefix: 'denied', action: 'home' },
  'not-found': { prefix: 'notFound', action: 'home' },
  maintenance: { prefix: 'maintenance', action: 'retry' },
};

/** SH-07 server-rendered states; the generic error state lives in error.tsx (client). */
export async function SystemPage({
  variant,
  locale,
}: {
  variant: ServerVariant;
  locale: string;
}): Promise<ReactNode> {
  const t = await getTranslations({ locale, namespace: 'system' });
  const k = KEYS[variant];
  return (
    <main id="main" className="mk-shell">
      <SystemState
        variant={variant}
        title={t(`${k.prefix}Title`)}
        body={t(`${k.prefix}Body`)}
        action={
          <a className="mk-btn mk-btn--primary" href={`/${locale}`}>
            {t(k.action)}
          </a>
        }
      />
    </main>
  );
}
