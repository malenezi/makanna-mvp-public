import type { ReactNode } from 'react';
import { roleLabelKey, type Experience } from '../auth/roles';
import { currentSession } from '../auth/server';
import { RoleShell } from './RoleShell';

/** Server layout for an experience: reads the session (already checked by the middleware). */
export async function ExperienceLayout({
  experience,
  children,
}: {
  experience: Experience;
  children: ReactNode;
}): Promise<ReactNode> {
  const s = await currentSession();
  const account = s ? { hint: s.hint, roleKey: roleLabelKey(s, experience) } : undefined;
  return (
    <RoleShell experience={experience} account={account}>
      {children}
    </RoleShell>
  );
}
