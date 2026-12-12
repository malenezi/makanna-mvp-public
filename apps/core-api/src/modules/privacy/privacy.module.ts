import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { ConsentPurposesController, MyConsentsController } from './api/consents.controller';
import { ConsentService } from './application/consent.service';

/** M09. Consent purposes, versioned texts, grant, decline, withdrawal and the consent guard (T-04-06). */
@Module({
  imports: [AuditModule],
  controllers: [MyConsentsController, ConsentPurposesController],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class PrivacyModule {}
