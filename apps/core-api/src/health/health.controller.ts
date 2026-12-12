import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/auth/permission.decorator';

@Controller('health')
export class HealthController {
  @Get('live')
  @Public()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @Public()
  ready(): { status: 'ok'; checks: Record<string, string> } {
    // Dependency checks (db, valkey, keycloak) are added with their modules in MS-1.
    return { status: 'ok', checks: {} };
  }
}
