// Public surface of the audit module (M12). Other modules import only from here.
export { AuditModule } from './audit.module';
export { AuditWriter, InvalidAuditEventError } from './application/audit-writer';
export { AuditVerifier, type ChainVerification } from './application/audit-verifier';
export type { AuditEventInput, AuditRecord } from './domain/audit-event';
export { FileAnchorSink, MemoryAnchorSink, type AnchorSink } from './infrastructure/anchor-sink';
