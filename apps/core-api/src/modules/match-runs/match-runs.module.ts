import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CandidatesModule } from '../candidates';
import { MatchingModule } from '../matching';
import { ReferenceDataModule } from '../reference-data';
import { VacanciesModule } from '../vacancies';
import { MatchRunController } from './api/match-run.controller';
import { RankedListController, VacancyMatchingController } from './api/ranked-list.controller';
import { MatchRunService } from './application/match-run.service';
import { RankedListService } from './application/ranked-list.service';

/**
 * M06 match runs (T-05-08). A separate Nest module from the AI job model (`matching`), which the
 * candidates and vacancies modules use for their own jobs: this one reads from both, so keeping it
 * apart avoids a module cycle.
 */
@Module({
  imports: [AuditModule, MatchingModule, CandidatesModule, VacanciesModule, ReferenceDataModule],
  controllers: [MatchRunController, RankedListController, VacancyMatchingController],
  providers: [MatchRunService, RankedListService],
  exports: [MatchRunService],
})
export class MatchRunsModule {}
