import { Module } from '@nestjs/common';
import { AuditController } from './api/audit.controller';
import { AuditVerifier } from './application/audit-verifier';
import { AuditWriter } from './application/audit-writer';

@Module({
  controllers: [AuditController],
  providers: [AuditWriter, AuditVerifier],
  exports: [AuditWriter, AuditVerifier],
})
export class AuditModule {}
