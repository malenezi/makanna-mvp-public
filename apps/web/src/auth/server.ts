import { cookies } from 'next/headers';
import { authConfig } from './config';
import { readSession, type Session } from './session';

/** The current session in server components (read only; the middleware keeps it fresh). */
export async function currentSession(): Promise<Session | null> {
  return readSession(await cookies(), authConfig().secret);
}
