import { Body, Controller, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { CvProcessingService } from '../application/cv-processing.service';

/**
 * Internal routes for CV processing (T-06-02, doc 04 §6). Only the AI service calls them, with a valid
 * service signature over method, path and exact body (AuthGuard); no user token is accepted. Responses
 * and bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class CvProcessingController {
  constructor(@Inject(CvProcessingService) private readonly svc: CvProcessingService) {}

  @Get(':jobId/cv-input')
  @ServiceOnly()
  input(@Param('jobId') jobId: string) {
    return this.svc.releaseInput(jobId);
  }

  @Put(':jobId/cv-artifacts')
  @HttpCode(200)
  @ServiceOnly()
  artifacts(@Param('jobId') jobId: string, @Body() body: unknown) {
    return this.svc.storeArtifacts(jobId, body);
  }
}
