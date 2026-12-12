import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { SystemState, type SystemStateVariant } from '@makanna/ui';

type ServerVariant = Exclude<SystemStateVariant, 'error'>;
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
          <a
            className="mk-btn mk-btn--primary"
            href={k.action === 'signIn' ? `/api/auth/sign-in?locale=${locale}` : `/${locale}`}
          >
            {t(k.action)}
          </a>
        }
      />
    </main>
  );
}
