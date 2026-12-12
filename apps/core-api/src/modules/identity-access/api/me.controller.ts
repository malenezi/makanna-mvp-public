import { Controller, Get } from '@nestjs/common';
import type { RequestContext } from '../../../common/auth/request-context';
import { Ctx, Permission } from '../../../common/auth/permission.decorator';

@Controller('me')
export class MeController {
  /** The caller's identity and roles, used by the web app to choose the experience (T-03-05). */
  @Get()
  @Permission('self.read')
  me(@Ctx() ctx: RequestContext) {
    return { userId: ctx.userId, roles: ctx.roles, establishmentId: ctx.establishmentId };
  }
}
