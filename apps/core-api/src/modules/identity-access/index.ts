// Public surface of identity-access (M01). Other modules import only from here.
export { IdentityAccessModule } from './identity-access.module';
export { Ctx, Permission, Public } from '../../common/auth/permission.decorator';
export {
  OidcTokenVerifier,
  TOKEN_VERIFIER,
  type TokenVerifier,
} from './application/token-verifier';
export {
  type RequestContext,
  type Role,
  ROLES,
  primaryRole,
} from '../../common/auth/request-context';
export { allPermissions, isAllowed, rolesFor } from './domain/permission-matrix';
export {
  INVITATION_SENDER,
  IDENTITY_DIRECTORY,
  type InvitationSender,
  type IdentityDirectory,
} from './application/ports';
export { APP_CONFIG } from './application/invitation.service';
export { MemoryInvitationSender, RecordOnlyIdentityDirectory } from './infrastructure/dev-adapters';
