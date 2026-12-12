import { Module } from '@nestjs/common';
import { ReferenceController } from './api/reference.controller';
import { ReferenceService } from './application/reference.service';

/** M05. Read API over the published taxonomy version; writes happen only through the audited importer. */
@Module({
  controllers: [ReferenceController],
  providers: [ReferenceService],
  exports: [ReferenceService],
})
export class ReferenceDataModule {}
