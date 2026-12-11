import type { ReactNode } from 'react';
import { getLocale } from 'next-intl/server';
import { SystemPage } from '../../shell/SystemPage';

/** SH-07 not found. Also used for records the user may not see, so existence is never disclosed. */
export default async function NotFound(): Promise<ReactNode> {
  return <SystemPage variant="not-found" locale={await getLocale()} />;
}
