import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';
import type { RequestContext } from '../../../common/auth/request-context';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { ProfileService } from '../application/profile.service';
import type { ExperienceInput, QualificationInput } from '../domain/profile';

/** SK-03 and SK-05: the seeker's own profile and skills. Nobody else reaches these routes. */
@Controller('me')
export class ProfileController {
  constructor(@Inject(ProfileService) private readonly svc: ProfileService) {}

  /** Lists the profile form offers (provisional configuration shared with the vacancy editor). */
  @Get('profile/settings')
  @Permission('profile.self')
  settings() {
    return this.svc.settingsView();
  }

  @Get('profile')
  @Permission('profile.self')
  get(@Ctx() ctx: RequestContext) {
    return this.svc.get(ctx);
  }

  @Patch('profile')
  @Permission('profile.self')
  update(@Ctx() ctx: RequestContext, @Body() body: Record<string, unknown>) {
    return this.svc.update(ctx, body);
  }

  @Post('profile/experiences')
  @Permission('profile.self')
  @Idempotent()
  addExperience(@Ctx() ctx: RequestContext, @Body() body: Partial<ExperienceInput>) {
    return this.svc.addExperience(ctx, body);
  }

  @Put('profile/experiences/:id')
  @Permission('profile.self')
  updateExperience(
    @Ctx() ctx: RequestContext,
    @Param('id') id: string,
    @Body() body: Partial<ExperienceInput>,
  ) {
    return this.svc.updateExperience(ctx, id, body);
  }

  @Delete('profile/experiences/:id')
  @Permission('profile.self')
  removeExperience(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.removeExperience(ctx, id);
  }

  @Post('profile/qualifications')
  @Permission('profile.self')
  @Idempotent()
  addQualification(@Ctx() ctx: RequestContext, @Body() body: Partial<QualificationInput>) {
    return this.svc.addQualification(ctx, body);
  }

  @Delete('profile/qualifications/:id')
  @Permission('profile.self')
  removeQualification(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.svc.removeQualification(ctx, id);
  }

  @Put('skills')
  @Permission('profile.self')
  setSkills(@Ctx() ctx: RequestContext, @Body() body: { skills?: unknown }) {
    return this.svc.setSkills(ctx, body);
  }

  @Post('skills/confirm')
  @HttpCode(200)
  @Permission('profile.self')
  @Idempotent()
  confirm(@Ctx() ctx: RequestContext) {
    return this.svc.confirmSkills(ctx);
  }
}
