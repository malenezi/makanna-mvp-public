import type { Role } from '../../../common/auth/request-context';

/**
 * Who may invite whom (doc 19 §10, OD-15 provisional; OD-21 seeker sources as configuration).
 * Roles are granted through invitations, never self-selected (SEC-06).
 */
export interface Inviter {
  roles: readonly Role[];
  establishmentId: string | null;
}

export interface InvitationRequest {
  role: Role;
  establishmentId: string | null;
}

export type InvitationSource = 'platform' | 'establishment';

export type PolicyResult =
  | { ok: true; source: InvitationSource; establishmentId: string | null }
  | {
      ok: false;
      reason:
        | 'role_not_grantable'
        | 'establishment_required'
        | 'establishment_not_allowed'
        | 'seeker_source_disabled';
    };

export function decideInvitation(
  inviter: Inviter,
  req: InvitationRequest,
  seekerSources: readonly InvitationSource[],
): PolicyResult {
  if (inviter.roles.includes('platform_admin') && inviter.establishmentId === null) {
    switch (req.role) {
      case 'employer_delegate':
      case 'employer_hr':
        return req.establishmentId
          ? { ok: true, source: 'platform', establishmentId: req.establishmentId }
          : { ok: false, reason: 'establishment_required' };
      case 'reviewer':
      case 'platform_admin':
        return req.establishmentId
          ? { ok: false, reason: 'establishment_not_allowed' }
          : { ok: true, source: 'platform', establishmentId: null };
      case 'seeker':
        if (req.establishmentId) return { ok: false, reason: 'establishment_not_allowed' };
        return seekerSources.includes('platform')
          ? { ok: true, source: 'platform', establishmentId: null }
          : { ok: false, reason: 'seeker_source_disabled' };
    }
  }
  if (inviter.roles.includes('employer_delegate') && inviter.establishmentId) {
    const own = inviter.establishmentId;
    if (req.establishmentId && req.establishmentId !== own)
      return { ok: false, reason: 'establishment_not_allowed' };
    if (req.role === 'employer_hr')
      return { ok: true, source: 'establishment', establishmentId: own };
    if (req.role === 'seeker') {
      return seekerSources.includes('establishment')
        ? { ok: true, source: 'establishment', establishmentId: own }
        : { ok: false, reason: 'seeker_source_disabled' };
    }
  }
  return { ok: false, reason: 'role_not_grantable' };
}
