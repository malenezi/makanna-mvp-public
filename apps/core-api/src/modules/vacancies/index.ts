// Public surface of vacancies (M04). Other modules import only from here.
export { VacanciesModule } from './vacancies.module';
export { VacancyService } from './application/vacancy.service';
export { VacancyExtractionService } from './application/vacancy-extraction.service';
export { VacancyEmbeddingService } from './application/vacancy-embedding.service';
export {
  VACANCY_STATUSES,
  VACANCY_TRANSITIONS,
  type VacancyStatus,
  type ReadinessGap,
} from './domain/vacancy';
