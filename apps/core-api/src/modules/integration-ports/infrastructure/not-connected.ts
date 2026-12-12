import { HttpStatus } from '@nestjs/common';
import { AppError } from '../../../common/errors';
import type {
  AnalyticsExportPort,
  EstablishmentRegistryPort,
  IdentityVerificationPort,
  JobExchangePort,
  ObjectStoragePort,
  PortHealth,
  QualificationVerificationPort,
} from '../application/ports';

const notConnected = (port: string) =>
  new AppError(
    'INTEGRATION_NOT_CONNECTED',
    HttpStatus.NOT_IMPLEMENTED,
    `The ${port} integration is not connected`,
  );

/**
 * Stub adapter for a port with no approved connection. Every call fails with a stable error, so nothing
 * can silently depend on an external system that does not exist yet (X1; no government integration).
 */
function stub<T extends object>(port: string, methods: string[]): T {
  const impl: Record<string, unknown> = {
    health: async (): Promise<PortHealth> => ({ port, adapter: 'stub', status: 'not_connected' }),
  };
  for (const m of methods) {
    impl[m] = async () => {
      throw notConnected(port);
    };
  }
  return impl as T;
}

export const notConnectedStorage = () =>
  stub<ObjectStoragePort>('object-storage', ['put', 'get', 'delete', 'presignUpload', 'stat']);
export const notConnectedAnalyticsExport = () =>
  stub<AnalyticsExportPort>('analytics-export', ['exportCsv']);
export const notConnectedIdentityVerification = () =>
  stub<IdentityVerificationPort>('identity-verification', ['verify']);
export const notConnectedEstablishmentRegistry = () =>
  stub<EstablishmentRegistryPort>('establishment-registry', ['lookup']);
export const notConnectedQualificationVerification = () =>
  stub<QualificationVerificationPort>('qualification-verification', ['verify']);
export const notConnectedJobExchange = () => stub<JobExchangePort>('job-exchange', ['publish']);
