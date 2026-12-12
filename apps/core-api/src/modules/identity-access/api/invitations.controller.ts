import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { notFound, validationFailed } from '../../../common/errors';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { type CreateInvitationInput, InvitationService } from '../application/invitation.service';
import type { RequestContext } from '../../../common/auth/request-context';
import { Ctx, Permission, Public } from '../../../common/auth/permission.decorator';

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

@Controller('invitations')
export class InvitationsController {
  constructor(@Inject(InvitationService) private readonly service: InvitationService) {}

  @Post()
  @Permission('invitation.create')
  @Idempotent()
  create(@Ctx() ctx: RequestContext, @Body() body: CreateInvitationInput) {
    if (!body || typeof body !== 'object') throw validationFailed();
    return this.service.create(ctx, body);
  }

  @Get()
  @Permission('invitation.read')
  list(@Ctx() ctx: RequestContext) {
    return this.service.list(ctx);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  @Permission('invitation.revoke')
  @Idempotent()
  revoke(
    @Ctx() ctx: RequestContext,
    @Param('id', new ParseUUIDPipe({ exceptionFactory: () => notFound() })) id: string,
  ) {
    return this.service.revoke(ctx, id);
  }

  @Get('preview/:token')
  @Public()
  preview(@Param('token') token: string) {
    if (!TOKEN.test(token)) throw notFound();
    return this.service.preview(token);
  }

  @Post('accept')
  @HttpCode(200)
  @Permission('invitation.accept')
  @Idempotent()
  accept(@Ctx() ctx: RequestContext, @Body() body: { token?: unknown }) {
    if (typeof body?.token !== 'string' || !TOKEN.test(body.token)) throw notFound();
    return this.service.accept(ctx, body.token);
  }
}
