/** The authenticated caller, derived from a verified access token. Never taken from the request body. */
export interface RequestContext {
  userId: string;
  roles: Role[];
  /** The establishment the user acts for (employer roles); null for seekers and platform roles. */
  establishmentId: string | null;
  requestId: string | null;
}

export const ROLES = [
  'seeker',
  'employer_delegate',
  'employer_hr',
  'reviewer',
  'platform_admin',
] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (r: unknown): r is Role => (ROLES as readonly unknown[]).includes(r);

/**
 * The role used for the database context. A user normally holds one product role. Platform roles apply
 * only without an establishment; an employer role without an establishment matches no tenant rows.
 */
export function primaryRole(ctx: RequestContext): Role {
  const order: Role[] = ctx.establishmentId
    ? ['employer_delegate', 'employer_hr', 'seeker']
    : ['platform_admin', 'reviewer', 'seeker', 'employer_delegate', 'employer_hr'];
  const found = order.find((r) => ctx.roles.includes(r));
  if (!found) throw new Error('no usable role');
  return found;
}
