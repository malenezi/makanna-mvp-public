/**
 * M14 integration ports (doc 04 §9, X1). Every external system sits behind one of these interfaces so
 * providers can be replaced without touching the modules that use them. Providers for SMS, email and
 * storage are not chosen yet (T-10-02 blocked; storage T-04-08); future systems are stubs only.
 */
export const SMS_PORT = Symbol('SMS_PORT');
export const EMAIL_PORT = Symbol('EMAIL_PORT');
export const OBJECT_STORAGE_PORT = Symbol('OBJECT_STORAGE_PORT');
export const ANALYTICS_EXPORT_PORT = Symbol('ANALYTICS_EXPORT_PORT');
export const IDENTITY_VERIFICATION_PORT = Symbol('IDENTITY_VERIFICATION_PORT');
export const ESTABLISHMENT_REGISTRY_PORT = Symbol('ESTABLISHMENT_REGISTRY_PORT');
export const QUALIFICATION_VERIFICATION_PORT = Symbol('QUALIFICATION_VERIFICATION_PORT');
export const JOB_EXCHANGE_PORT = Symbol('JOB_EXCHANGE_PORT');
export const PORT_REGISTRY = Symbol('PORT_REGISTRY');

export type PortStatus = 'up' | 'down' | 'development' | 'not_connected';

export interface PortHealth {
  port: string;
  adapter: string;
  status: PortStatus;
}

export interface HealthReporting {
  health(): Promise<PortHealth>;
}

/** Why a message is sent; used for preferences and metrics (M10), never contains personal data. */
export type MessagePurpose = 'invitation' | 'sign_in_code' | 'notification';

export interface SmsPort extends HealthReporting {
  send(message: { to: string; text: string; purpose: MessagePurpose }): Promise<void>;
}

export interface EmailPort extends HealthReporting {
  send(message: {
    to: string;
    subject: string;
    text: string;
    purpose: MessagePurpose;
  }): Promise<void>;
}

/**
 * S3-compatible storage (ADR-015). Browsers upload straight to quarantine through a short-lived presigned
 * PUT constrained by type and size; nothing reads a quarantined object before the malware scan (A01).
 * Development uses a local folder with signed upload URLs; the S3 adapter (MinIO in development, the
 * provider's storage later) arrives with portable staging in increment 3.
 */
export interface PresignedUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface ObjectStoragePort extends HealthReporting {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
  presignUpload(
    key: string,
    constraints: { contentType: string; maxBytes: number; ttlSeconds: number },
  ): Promise<PresignedUpload>;
  stat(key: string): Promise<{ size: number; contentType: string | null } | null>;
}

/** CSV and read-only API exports for indicators (C6). Adapter arrives with reporting (MS-5). */
export interface AnalyticsExportPort extends HealthReporting {
  exportCsv(dataset: string, rows: Array<Record<string, string | number | null>>): Promise<string>;
}

// Future systems (design only, X1): no connection until an agreement and Client approval exist.

export interface IdentityVerificationPort extends HealthReporting {
  verify(request: { subjectRef: string }): Promise<{ verified: boolean }>;
}

export interface EstablishmentRegistryPort extends HealthReporting {
  lookup(request: { registryNumber: string }): Promise<{ found: boolean; name?: string }>;
}

export interface QualificationVerificationPort extends HealthReporting {
  verify(request: { qualificationRef: string }): Promise<{ verified: boolean }>;
}

export interface JobExchangePort extends HealthReporting {
  publish(request: { vacancyRef: string }): Promise<void>;
}
