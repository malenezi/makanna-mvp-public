import { Body, Controller, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { VacancyEmbeddingService } from '../application/vacancy-embedding.service';

/**
 * Internal routes for vacancy embeddings (T-05-07, doc 04 §6). Only the AI service calls them, with a
 * valid service signature (AuthGuard); no user token is accepted. Bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class VacancyEmbeddingController {
  constructor(@Inject(VacancyEmbeddingService) private readonly svc: VacancyEmbeddingService) {}

  @Get(':jobId/vacancy-embedding-input')
  @ServiceOnly()
  input(@Param('jobId') jobId: string) {
    return this.svc.releaseInput(jobId);
  }

  @Put(':jobId/vacancy-embedding')
  @HttpCode(200)
  @ServiceOnly()
  store(@Param('jobId') jobId: string, @Body() body: unknown) {
    return this.svc.store(jobId, body);
  }
}
