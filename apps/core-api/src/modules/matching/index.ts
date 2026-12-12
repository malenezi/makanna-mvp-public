// Public surface of matching (M06). Other modules import only from here.
export { MatchingModule } from './matching.module';
export { AiJobsService, type NewAiJob } from './application/ai-jobs.service';
export { AiServiceClient } from './application/ai-service.client';
export { AiDispatcher, DispatchError } from './application/ai-dispatcher';
export { AI_JOB_TYPES, COST_LIMIT_CODES, isCostLimit, type AiJobType } from './domain/ai-job';
export {
  EMBEDDING_DIMENSIONS,
  embeddingInputHash,
  validateEmbedding,
  vectorLiteral,
  type EmbeddingBody,
  type EmbeddingInput,
  type EmbeddingSegment,
} from './domain/embedding';
export {
  SKILL_PAGE_SIZE,
  SkillEmbeddingService,
  taxonomySubject,
  type SkillPage,
} from './application/skill-embedding.service';
