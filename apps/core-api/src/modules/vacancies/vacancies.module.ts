import { Module } from '@nestjs/common';
import { loadConfig } from '../../config';
import { AuditModule } from '../audit';
import { EstablishmentsModule } from '../establishments';
import { MatchingModule } from '../matching';
import { ReferenceDataModule } from '../reference-data';
import { VacanciesController } from './api/vacancies.controller';
import { VacancyEmbeddingService } from './application/vacancy-embedding.service';
import { VacancyExtractionService } from './application/vacancy-extraction.service';
import { VACANCY_SETTINGS, VacancyService } from './application/vacancy.service';
import { VacancyEmbeddingController } from './api/vacancy-embedding.controller';
import { VacancyExtractionController } from './api/vacancy-extraction.controller';
import { VacancyRepository } from './infrastructure/vacancy.repository';

/** M04. The vacancy file: fields, classification, skills confirmation and lifecycle (T-04-10, T-04-11). */
@Module({
  imports: [AuditModule, ReferenceDataModule, EstablishmentsModule, MatchingModule],
  controllers: [VacanciesController, VacancyExtractionController, VacancyEmbeddingController],
  providers: [
    VacancyRepository,
    VacancyService,
    VacancyExtractionService,
    VacancyEmbeddingService,
    { provide: VACANCY_SETTINGS, useFactory: () => loadConfig().vacancies },
  ],
  exports: [VacancyService, VacancyExtractionService, VacancyEmbeddingService],
})
export class VacanciesModule {}
