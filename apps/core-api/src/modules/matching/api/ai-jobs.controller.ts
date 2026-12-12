import { Body, Controller, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import { ServiceOnly } from '../../../common/auth/permission.decorator';
import { AiJobsService } from '../application/ai-jobs.service';

/**
 * Internal callback from the AI service (T-05-01, doc 04 §6). No user token: the global guard accepts only a
 * valid service signature over the exact body, within the replay window.
 */
@Controller('internal/ai-jobs')
export class AiJobsController {
  constructor(@Inject(AiJobsService) private readonly svc: AiJobsService) {}

  @Post(':jobId/result')
  @HttpCode(200)
  @ServiceOnly()
  result(@Param('jobId') jobId: string, @Body() body: unknown, @Req() req: { rawBody?: Buffer }) {
    return this.svc.acceptResult(jobId, body, req.rawBody ?? Buffer.alloc(0));
  }
}
