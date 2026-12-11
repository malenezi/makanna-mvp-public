import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@makanna/ui';

/** Placeholder for a navigation target whose screen arrives in a later milestone. */
export async function PendingScreen({ title }: { title: string }): Promise<ReactNode> {
  const t = await getTranslations('shell');
  return (
    <>
      <h1 className="mk-page-title">{title}</h1>
      <EmptyState title={t('pendingTitle')} body={t('pendingBody')} />
    </>
  );
}
