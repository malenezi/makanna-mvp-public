import { Global, Module } from '@nestjs/common';
import { loadConfig } from '../../config';
import { DevUploadsController } from './api/dev-uploads.controller';
import { IntegrationsController } from './api/integrations.controller';
import {
  ANALYTICS_EXPORT_PORT,
  EMAIL_PORT,
  ESTABLISHMENT_REGISTRY_PORT,
  IDENTITY_VERIFICATION_PORT,
  JOB_EXCHANGE_PORT,
  OBJECT_STORAGE_PORT,
  PORT_REGISTRY,
  QUALIFICATION_VERIFICATION_PORT,
  SMS_PORT,
  type HealthReporting,
} from './application/ports';
import { DevOutboxEmailAdapter, DevOutboxSmsAdapter } from './infrastructure/dev-adapters';
import { DevFilesystemStorage } from './infrastructure/dev-storage';
import {
  notConnectedAnalyticsExport,
  notConnectedEstablishmentRegistry,
  notConnectedIdentityVerification,
  notConnectedJobExchange,
  notConnectedQualificationVerification,
  notConnectedStorage,
} from './infrastructure/not-connected';

const PORTS = [
  SMS_PORT,
  EMAIL_PORT,
  OBJECT_STORAGE_PORT,
  ANALYTICS_EXPORT_PORT,
  IDENTITY_VERIFICATION_PORT,
  ESTABLISHMENT_REGISTRY_PORT,
  QUALIFICATION_VERIFICATION_PORT,
  JOB_EXCHANGE_PORT,
];

/**
 * M14. Adapters are chosen here from configuration. Production refuses the development messaging
 * adapters, so a real deployment cannot start without approved providers (T-10-02).
 */
@Global()
@Module({
  controllers: [IntegrationsController, DevUploadsController],
  providers: [
    {
      provide: SMS_PORT,
      useFactory: () => {
        const cfg = loadConfig();
        if (cfg.production) throw new Error('SMS provider not configured (T-10-02)');
        return new DevOutboxSmsAdapter(cfg.devOutboxDir);
      },
    },
    {
      provide: EMAIL_PORT,
      useFactory: () => {
        const cfg = loadConfig();
        if (cfg.production) throw new Error('Email provider not configured (T-10-02)');
        return new DevOutboxEmailAdapter(cfg.devOutboxDir);
      },
    },
    {
      provide: OBJECT_STORAGE_PORT,
      useFactory: () => {
        const cfg = loadConfig();
        if (cfg.storage.driver === 'none') return notConnectedStorage();
        if (cfg.production)
          throw new Error('Object storage provider not configured (T-04-08, D-02)');
        return new DevFilesystemStorage(
          cfg.storage.devDir,
          cfg.storage.publicBaseUrl,
          cfg.storage.uploadSecret,
        );
      },
    },
    { provide: ANALYTICS_EXPORT_PORT, useFactory: notConnectedAnalyticsExport },
    { provide: IDENTITY_VERIFICATION_PORT, useFactory: notConnectedIdentityVerification },
    { provide: ESTABLISHMENT_REGISTRY_PORT, useFactory: notConnectedEstablishmentRegistry },
    { provide: QUALIFICATION_VERIFICATION_PORT, useFactory: notConnectedQualificationVerification },
    { provide: JOB_EXCHANGE_PORT, useFactory: notConnectedJobExchange },
    {
      provide: PORT_REGISTRY,
      useFactory: (...ports: HealthReporting[]) => ports,
      inject: PORTS,
    },
  ],
  exports: PORTS,
})
export class IntegrationPortsModule {}
