import { Module } from '@nestjs/common';
import { loadConfig } from '../../config';
import { AuditModule } from '../audit';
import { ReferenceDataModule } from '../reference-data';
import { EstablishmentsController } from './api/establishments.controller';
import { ESTABLISHMENT_SETTINGS, EstablishmentService } from './application/establishment.service';
import { EstablishmentRepository } from './infrastructure/establishment.repository';

/** M02. Registration, activation, rejection and suspension (T-04-05). */
@Module({
  imports: [AuditModule, ReferenceDataModule],
  controllers: [EstablishmentsController],
  providers: [
    EstablishmentRepository,
    EstablishmentService,
    {
      provide: ESTABLISHMENT_SETTINGS,
      useFactory: () => ({ sizeBands: loadConfig().establishments.sizeBands }),
    },
  ],
  exports: [EstablishmentService],
})
export class EstablishmentsModule {}
