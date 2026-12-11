import type { ReactNode } from 'react';
import { RoleShell } from '../../../../shell/RoleShell';

export default function Layout({ children }: { children: ReactNode }): ReactNode {
  return <RoleShell experience="seeker">{children}</RoleShell>;
}
