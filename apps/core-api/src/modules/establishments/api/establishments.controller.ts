import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { notFound } from '../../../common/errors';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { EstablishmentService } from '../application/establishment.service';

const uuid = () => new ParseUUIDPipe({ exceptionFactory: () => notFound() });

@Controller('establishments')
export class EstablishmentsController {
  constructor(@Inject(EstablishmentService) private readonly svc: EstablishmentService) {}

  /** Registration options (size bands are configuration while the sources define none). */
  @Get('settings')
  @Permission('establishment.read')
  settings() {
    return this.svc.settingsView();
  }

  @Post()
  @Permission('establishment.create')
  @Idempotent()
  create(@Ctx() ctx: RequestContext, @Body() body: { nameAr?: unknown; nameEn?: unknown }) {
    return this.svc.create(ctx, body ?? {});
  }

  @Get()
  @Permission('establishment.list')
  list(@Ctx() ctx: RequestContext, @Query('status') status?: string) {
    return this.svc.list(ctx, status);
  }

  @Get(':id')
  @Permission('establishment.read')
  get(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.get(ctx, id);
  }

  @Patch(':id')
  @Permission('establishment.update')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.svc.update(ctx, id, body);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Permission('establishment.submit')
  @Idempotent()
  submit(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'submit', undefined);
  }

  @Post(':id/activate')
  @HttpCode(200)
  @Permission('establishment.decide')
  @Idempotent()
  activate(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'activate', undefined);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Permission('establishment.decide')
  @Idempotent()
  reject(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: { reason?: unknown },
  ) {
    return this.svc.transition(ctx, id, 'reject', body);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @Permission('establishment.decide')
  @Idempotent()
  suspend(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: { reason?: unknown },
  ) {
    return this.svc.transition(ctx, id, 'suspend', body);
  }

  @Post(':id/reinstate')
  @HttpCode(200)
  @Permission('establishment.decide')
  @Idempotent()
  reinstate(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'reinstate', undefined);
  }
}
