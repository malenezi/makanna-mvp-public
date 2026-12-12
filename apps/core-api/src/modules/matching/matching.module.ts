import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { ReferenceDataModule } from '../reference-data';
import { AiJobsController } from './api/ai-jobs.controller';
import { SkillEmbeddingController } from './api/skill-embedding.controller';
import { AiDispatcher } from './application/ai-dispatcher';
import { AiJobsService } from './application/ai-jobs.service';
import { SkillEmbeddingService } from './application/skill-embedding.service';

/** M06 matching. Increment 3 starts with the AI job model and its signed callback (T-05-01). */
@Module({
  imports: [AuditModule, ReferenceDataModule],
  controllers: [AiJobsController, SkillEmbeddingController],
  providers: [AiJobsService, AiDispatcher, SkillEmbeddingService],
  exports: [AiJobsService, AiDispatcher, SkillEmbeddingService],
})
export class MatchingModule {}
