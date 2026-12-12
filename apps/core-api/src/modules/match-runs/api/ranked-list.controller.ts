import { Controller, Get, Inject, Param } from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { RankedListService } from '../application/ranked-list.service';

/** Ranked lists for platform administrators (D-25, until review assignments in T-06-04). */
@Controller('admin/match-runs')
export class RankedListController {
  constructor(@Inject(RankedListService) private readonly svc: RankedListService) {}

  @Get()
  @Permission('match.results.read')
  list(@Ctx() ctx: RequestContext) {
    return this.svc.listScored(ctx);
  }

  @Get(':id')
  @Permission('match.results.read')
  get(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.rankedList(ctx, id);
  }
}

/** The employer's view of matching on a vacancy: status only (BR-01). */
@Controller('vacancies')
export class VacancyMatchingController {
  constructor(@Inject(RankedListService) private readonly svc: RankedListService) {}

  @Get(':id/matching')
  @Permission('vacancy.read')
  status(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.status(ctx, id);
  }
}
