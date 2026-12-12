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
  Put,
  Query,
} from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { notFound } from '../../../common/errors';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { VacancyService } from '../application/vacancy.service';

const uuid = () => new ParseUUIDPipe({ exceptionFactory: () => notFound() });

@Controller('vacancies')
export class VacanciesController {
  constructor(@Inject(VacancyService) private readonly svc: VacancyService) {}

  /** Options for the editor (provisional lists until the Client confirms them). */
  @Get('settings')
  @Permission('vacancy.read')
  settings() {
    return this.svc.settingsView();
  }

  @Post()
  @Permission('vacancy.create')
  @Idempotent()
  create(@Ctx() ctx: RequestContext, @Body() body: Record<string, unknown>) {
    return this.svc.create(ctx, body);
  }

  @Get()
  @Permission('vacancy.read')
  list(@Ctx() ctx: RequestContext, @Query('status') status?: string) {
    return this.svc.list(ctx, status);
  }

  @Get(':id')
  @Permission('vacancy.read')
  get(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.get(ctx, id);
  }

  @Patch(':id')
  @Permission('vacancy.update')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.svc.update(ctx, id, body);
  }

  @Put(':id/classification')
  @Permission('vacancy.update')
  classify(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: { occupationCode?: unknown },
  ) {
    return this.svc.setClassification(ctx, id, body);
  }

  @Put(':id/skills')
  @Permission('vacancy.update')
  skills(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: { skills?: unknown },
  ) {
    return this.svc.setSkills(ctx, id, body);
  }

  @Get(':id/extraction')
  @Permission('vacancy.read')
  extraction(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.getExtraction(ctx, id);
  }

  @Post(':id/extraction')
  @HttpCode(202)
  @Permission('vacancy.update')
  @Idempotent()
  requestExtraction(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.requestExtraction(ctx, id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Permission('vacancy.update')
  @Idempotent()
  confirm(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.confirm(ctx, id);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @Permission('vacancy.publish')
  @Idempotent()
  publish(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'publish', undefined);
  }

  @Post(':id/pause')
  @HttpCode(200)
  @Permission('vacancy.publish')
  @Idempotent()
  pause(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'pause', undefined);
  }

  @Post(':id/resume')
  @HttpCode(200)
  @Permission('vacancy.publish')
  @Idempotent()
  resume(@Ctx() ctx: RequestContext, @Param('id', uuid()) id: string) {
    return this.svc.transition(ctx, id, 'resume', undefined);
  }

  @Post(':id/close')
  @HttpCode(200)
  @Permission('vacancy.publish')
  @Idempotent()
  close(
    @Ctx() ctx: RequestContext,
    @Param('id', uuid()) id: string,
    @Body() body: { reason?: unknown },
  ) {
    return this.svc.transition(ctx, id, 'close', body);
  }
}
