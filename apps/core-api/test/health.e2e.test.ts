import 'reflect-metadata';
import { Controller, Get, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HealthController } from '../src/health/health.controller';
import { ProblemDetailsFilter } from '../src/common/problem-details.filter';

@Controller('boom')
class BoomController {
  @Get()
  boom(): never {
    throw new NotFoundException('Vacancy not found');
  }
}

describe('health and problem details', () => {
  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  > extends infer M
    ? M extends { createNestApplication: () => infer A }
      ? A
      : never
    : never;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [HealthController, BoomController],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.init();
  });
  afterAll(async () => app.close());

  it('GET /health/live', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200, { status: 'ok' });
  });
  it('errors are RFC 9457', async () => {
    const res = await request(app.getHttpServer()).get('/boom').expect(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 404, title: 'Vacancy not found', instance: '/boom' });
  });
});
