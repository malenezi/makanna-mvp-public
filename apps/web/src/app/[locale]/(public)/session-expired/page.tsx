import type { ReactNode } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { SystemPage } from '../../../../shell/SystemPage';

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SystemPage variant="session-expired" locale={locale} />;
}
