import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { notFound } from '../../../common/errors';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { ConsentService } from '../application/consent.service';
import type { PurposeTextInput } from '../domain/consent';

const PURPOSE = /^[a-z][a-z_]{1,40}$/;

/** SK-01 and SK-12: the person's own consents. Nobody else reads or changes them. */
@Controller('me/consents')
export class MyConsentsController {
  constructor(@Inject(ConsentService) private readonly svc: ConsentService) {}

  @Get()
  @Permission('consent.self')
  mine(@Ctx() ctx: RequestContext) {
    return this.svc.mine(ctx);
  }

  @Post()
  @HttpCode(200)
  @Permission('consent.self')
  @Idempotent()
  decide(@Ctx() ctx: RequestContext, @Body() body: { decisions?: unknown }) {
    return this.svc.decide(ctx, body);
  }

  @Get('history')
  @Permission('consent.self')
  history(@Ctx() ctx: RequestContext) {
    return this.svc.history(ctx);
  }

  @Post(':purpose/withdraw')
  @HttpCode(200)
  @Permission('consent.self')
  @Idempotent()
  withdraw(@Ctx() ctx: RequestContext, @Param('purpose') purpose: string) {
    if (!PURPOSE.test(purpose)) throw notFound();
    return this.svc.withdraw(ctx, purpose);
  }
}

/** AD-08: consent purposes and versioned texts (screen in MS-6). */
@Controller('admin/consent-purposes')
export class ConsentPurposesController {
  constructor(@Inject(ConsentService) private readonly svc: ConsentService) {}

  @Get()
  @Permission('consent.purpose.manage')
  list(@Ctx() ctx: RequestContext) {
    return this.svc.purposes(ctx);
  }

  @Post(':purpose/versions')
  @Permission('consent.purpose.manage')
  @Idempotent()
  publish(
    @Ctx() ctx: RequestContext,
    @Param('purpose') purpose: string,
    @Body() body: Partial<PurposeTextInput>,
  ) {
    if (!PURPOSE.test(purpose)) throw notFound();
    return this.svc.publishVersion(ctx, purpose, body);
  }
}
