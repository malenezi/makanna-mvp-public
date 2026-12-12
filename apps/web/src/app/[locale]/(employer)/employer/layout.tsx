import type { ReactNode } from 'react';
import { ExperienceLayout } from '../../../../shell/ExperienceLayout';

export const dynamic = 'force-dynamic';

export default function Layout({ children }: { children: ReactNode }): ReactNode {
  return <ExperienceLayout experience="employer">{children}</ExperienceLayout>;
}
