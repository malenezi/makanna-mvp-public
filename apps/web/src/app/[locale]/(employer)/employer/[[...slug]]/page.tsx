import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { NAVIGATION } from '../../../../../shell/navigation';
import { PendingScreen } from '../../../../../shell/PendingScreen';

/** Navigation targets of this experience; screens replace this placeholder from MS-3 on. */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; slug?: string[] }>;
}): Promise<ReactNode> {
  const { locale, slug = [] } = await params;
  setRequestLocale(locale);
  // Only the first segment selects the section; deeper paths (e.g. /[id]/offer) stay in it.
  const path = ['/employer', ...slug.slice(0, 1)].join('/');
  const id = NAVIGATION.employer.find((e) => e.path === path)?.id;
  if (!id) notFound();
  const t = await getTranslations('shell');
  return <PendingScreen title={t(`employer.${id}`)} />;
}
