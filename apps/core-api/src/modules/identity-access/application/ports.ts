import type { Channel } from '../domain/contact';
import type { Role } from '../../../common/auth/request-context';

export const INVITATION_SENDER = Symbol('INVITATION_SENDER');
export const IDENTITY_DIRECTORY = Symbol('IDENTITY_DIRECTORY');

/** Delivers the invitation link. SMS and email providers are not chosen yet; adapters sit behind this port. */
export interface InvitationSender {
  send(message: {
    channel: Channel;
    to: string;
    link: string;
    role: Role;
    expiresAt: Date;
  }): Promise<void>;
}

/** Keeps the identity provider (Keycloak, ADR-004) in step with role bindings recorded by the platform. */
export interface IdentityDirectory {
  /**
   * Makes sure the invitee can sign in (there is no self-registration). Creates an account without any
   * role; roles are granted only on acceptance.
   */
  ensureUser(channel: Channel, contact: string): Promise<void>;
  /**
   * Hashes (see `contactHash`) of the user's verified sign-in contacts, used to check that the person
   * accepting an invitation is the person it was sent to. `null` when the directory cannot tell.
   */
  contactHashesOf(userId: string): Promise<string[] | null>;
  grantRole(userId: string, role: Role, establishmentId: string | null): Promise<void>;
}
