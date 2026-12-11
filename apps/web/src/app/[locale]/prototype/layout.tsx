import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { PrototypeStore } from '../../../prototype/store';

/** «نموذج واجهات تفاعلي»: review aid with synthetic data; never indexed. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'en' ? 'Interactive interface prototype' : 'نموذج واجهات تفاعلي',
    robots: { index: false, follow: false },
  };
}

export default function PrototypeLayout({ children }: { children: ReactNode }): ReactNode {
  return <PrototypeStore>{children}</PrototypeStore>;
}
