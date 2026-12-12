import { Body, Controller, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { VacancyExtractionService } from '../application/vacancy-extraction.service';

/**
 * Internal routes for vacancy extraction (T-05-06, doc 04 §6). Only the AI service calls them, with a
 * valid service signature over method, path and exact body (AuthGuard); no user token is accepted.
 * Responses and bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class VacancyExtractionController {
  constructor(@Inject(VacancyExtractionService) private readonly svc: VacancyExtractionService) {}

  @Get(':jobId/vacancy-input')
  @ServiceOnly()
  input(@Param('jobId') jobId: string) {
    return this.svc.releaseInput(jobId);
  }

  @Put(':jobId/vacancy-suggestions')
  @HttpCode(200)
  @ServiceOnly()
  suggestions(@Param('jobId') jobId: string, @Body() body: unknown) {
    return this.svc.storeSuggestions(jobId, body);
  }
}
