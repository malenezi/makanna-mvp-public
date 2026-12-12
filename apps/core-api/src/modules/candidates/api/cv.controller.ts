import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { CvService } from '../application/cv.service';
import { SkillSuggestionsService } from '../application/skill-suggestions.service';

/** SK-04: the seeker's own CV documents. Every step needs the `cv_processing` consent. */
@Controller('me/cv')
export class CvController {
  constructor(
    @Inject(CvService) private readonly svc: CvService,
    @Inject(SkillSuggestionsService) private readonly suggestions: SkillSuggestionsService,
  ) {}

  /** T-05-05: skills suggested from the current CV, with evidence, confidence, flags and limitations. */
  @Get('skill-suggestions')
  @Permission('cv.self')
  listSuggestions(@Ctx() ctx: RequestContext) {
    return this.suggestions.list(ctx);
  }

  @Post('skill-suggestions/:skill/accept')
  @HttpCode(200)
  @Permission('cv.self')
  @Idempotent()
  accept(@Ctx() ctx: RequestContext, @Param('skill') skill: string) {
    return this.suggestions.decide(ctx, skill, 'accepted');
  }

  @Post('skill-suggestions/:skill/dismiss')
  @HttpCode(200)
  @Permission('cv.self')
  @Idempotent()
  dismiss(@Ctx() ctx: RequestContext, @Param('skill') skill: string) {
    return this.suggestions.decide(ctx, skill, 'dismissed');
  }

  @Get()
  @Permission('cv.self')
  list(@Ctx() ctx: RequestContext) {
    return this.svc.list(ctx);
  }

  @Post('uploads')
  @Permission('cv.self')
  @Idempotent()
  request(
    @Ctx() ctx: RequestContext,
    @Body() body: { fileName?: unknown; contentType?: unknown; size?: unknown },
  ) {
    return this.svc.requestUpload(ctx, body);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Permission('cv.self')
  @Idempotent()
  complete(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.completeUpload(ctx, id);
  }

  @Delete(':id')
  @Permission('cv.self')
  remove(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.remove(ctx, id);
  }
}
