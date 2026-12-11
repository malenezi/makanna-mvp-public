import type { ReactNode } from 'react';
import { setRequestLocale } from 'next-intl/server';
import { PrototypeApp } from '../../../../prototype/PrototypeApp';

export default async function PrototypePage({
  params,
}: {
  params: Promise<{ locale: string; slug?: string[] }>;
}): Promise<ReactNode> {
  const { locale, slug = [] } = await params;
  setRequestLocale(locale);
  return <PrototypeApp locale={locale === 'en' ? 'en' : 'ar'} slug={slug} />;
}
