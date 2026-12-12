import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { loadConfig } from '../../config';
import { AuditModule } from '../audit';
import { EMAIL_PORT, SMS_PORT, type EmailPort, type SmsPort } from '../integration-ports';
import { AuthGuard } from './api/auth.guard';
import { InvitationsController } from './api/invitations.controller';
import { MeController } from './api/me.controller';
import { APP_CONFIG, InvitationService } from './application/invitation.service';
import { IDENTITY_DIRECTORY, INVITATION_SENDER } from './application/ports';
import { OidcTokenVerifier, TOKEN_VERIFIER } from './application/token-verifier';
import { assertMatrixConsistent } from './domain/permission-matrix';
import { PortInvitationSender, RecordOnlyIdentityDirectory } from './infrastructure/dev-adapters';
import { KeycloakIdentityDirectory } from './infrastructure/keycloak-directory';

assertMatrixConsistent();

/** M01: token verification, the deny-by-default permission guard, and invitations. */
@Module({
  imports: [AuditModule],
  controllers: [MeController, InvitationsController],
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    {
      provide: TOKEN_VERIFIER,
      useFactory: () => {
        const { issuer, audience, jwksUrl } = loadConfig().oidc;
        return OidcTokenVerifier.fromIssuer(issuer, audience, jwksUrl);
      },
    },
    {
      provide: INVITATION_SENDER,
      useFactory: (sms: SmsPort, email: EmailPort) => new PortInvitationSender(sms, email),
      inject: [SMS_PORT, EMAIL_PORT],
    },
    {
      provide: IDENTITY_DIRECTORY,
      useFactory: () => {
        const cfg = loadConfig();
        if (cfg.keycloak) return new KeycloakIdentityDirectory(cfg.keycloak);
        if (cfg.production) {
          throw new Error('KEYCLOAK_CLIENT_SECRET is required in production (identity directory)');
        }
        return new RecordOnlyIdentityDirectory();
      },
    },
    InvitationService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class IdentityAccessModule {}
