import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { SkillEmbeddingService } from '../application/skill-embedding.service';

/**
 * Internal routes for reference-skill embeddings (T-05-07, doc 04 §6). Only the AI service calls them,
 * with a valid service signature (AuthGuard). Bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class SkillEmbeddingController {
  constructor(@Inject(SkillEmbeddingService) private readonly svc: SkillEmbeddingService) {}

  @Get(':jobId/skill-embedding-input/:page')
  @ServiceOnly()
  input(@Param('jobId') jobId: string, @Param('page', ParseIntPipe) page: number) {
    return this.svc.releaseInput(jobId, page);
  }

  @Put(':jobId/skill-embeddings/:page')
  @HttpCode(200)
  @ServiceOnly()
  store(
    @Param('jobId') jobId: string,
    @Param('page', ParseIntPipe) page: number,
    @Body() body: unknown,
  ) {
    return this.svc.store(jobId, page, body);
  }
}
