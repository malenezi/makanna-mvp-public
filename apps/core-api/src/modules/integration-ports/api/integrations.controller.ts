import { Controller, Get, Inject } from '@nestjs/common';
import { Permission } from '../../../common/auth/permission.decorator';
import { PORT_REGISTRY, type HealthReporting, type PortHealth } from '../application/ports';

@Controller('admin/integrations')
export class IntegrationsController {
  constructor(@Inject(PORT_REGISTRY) private readonly ports: HealthReporting[]) {}

  /** Which adapter serves each port and whether it is connected (no secrets, no endpoints). */
  @Get()
  @Permission('integration.read')
  async list(): Promise<{ ports: PortHealth[] }> {
    const ports = await Promise.all(
      this.ports.map((p) =>
        p
          .health()
          .catch((): PortHealth => ({ port: 'unknown', adapter: 'unknown', status: 'down' })),
      ),
    );
    return { ports };
  }
}
