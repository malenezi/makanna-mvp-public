import { Body, Controller, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { CandidateEmbeddingService } from '../application/candidate-embedding.service';

/**
 * Internal routes for profile embeddings (T-05-07, doc 04 §6). Only the AI service calls them, with a
 * valid service signature (AuthGuard); no user token is accepted. Bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class CandidateEmbeddingController {
  constructor(@Inject(CandidateEmbeddingService) private readonly svc: CandidateEmbeddingService) {}

  @Get(':jobId/profile-embedding-input')
  @ServiceOnly()
  input(@Param('jobId') jobId: string) {
    return this.svc.releaseInput(jobId);
  }

  @Put(':jobId/profile-embedding')
  @HttpCode(200)
  @ServiceOnly()
  store(@Param('jobId') jobId: string, @Body() body: unknown) {
    return this.svc.store(jobId, body);
  }
}
