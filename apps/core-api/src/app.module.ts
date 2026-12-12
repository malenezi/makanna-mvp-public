import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { IdempotencyInterceptor } from './common/idempotency/idempotency.interceptor';
import { LoggerModule } from 'nestjs-pino';
import { HealthController } from './health/health.controller';
import { REDACT_PATHS, scrub } from './common/pii-scrubber';
import { DatabaseModule } from './db/database.module';
import { AuditModule } from './modules/audit';
import { CandidatesModule } from './modules/candidates';
import { EstablishmentsModule } from './modules/establishments';
import { IdentityAccessModule } from './modules/identity-access';
import { IntegrationPortsModule } from './modules/integration-ports';
import { MatchRunsModule } from './modules/match-runs';
import { MatchingModule } from './modules/matching';
import { PrivacyModule } from './modules/privacy';
import { ReferenceDataModule } from './modules/reference-data';
import { VacanciesModule } from './modules/vacancies';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: { paths: REDACT_PATHS, censor: '[redacted]' },
        formatters: { log: (obj: Record<string, unknown>) => scrub(obj) },
      },
    }),
    DatabaseModule,
    AuditModule,
    IntegrationPortsModule,
    IdentityAccessModule,
    ReferenceDataModule,
    EstablishmentsModule,
    VacanciesModule,
    PrivacyModule,
    CandidatesModule,
    MatchingModule,
    MatchRunsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor }],
})
export class AppModule {}
