import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { HealthController } from './health/health.controller';
import { REDACT_PATHS, scrub } from './common/pii-scrubber';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: { paths: REDACT_PATHS, censor: '[redacted]' },
        formatters: { log: (obj: Record<string, unknown>) => scrub(obj) },
      },
    }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
