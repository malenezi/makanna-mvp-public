import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  ready(): { status: 'ok'; checks: Record<string, string> } {
    // Dependency checks (db, valkey, keycloak) are added with their modules in MS-1.
    return { status: 'ok', checks: {} };
  }
}
