import { Body, Controller, Get, HttpCode, Inject, Param, Put } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { MatchRunService } from '../application/match-run.service';

/**
 * Internal routes of a match run (T-05-08, doc 04 §6). Only the AI service calls them, with a valid
 * service signature (AuthGuard); no user token is accepted. Bodies are never logged.
 */
@Controller('internal/ai-jobs')
export class MatchRunController {
  constructor(@Inject(MatchRunService) private readonly svc: MatchRunService) {}

  @Get(':jobId/match-input')
  @ServiceOnly()
  input(@Param('jobId') jobId: string) {
    return this.svc.releaseInput(jobId);
  }

  @Put(':jobId/match-results')
  @HttpCode(200)
  @ServiceOnly()
  store(@Param('jobId') jobId: string, @Body() body: unknown) {
    return this.svc.store(jobId, body);
  }
}
