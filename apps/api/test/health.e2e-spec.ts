import { healthSchema } from '@almafarms/shared';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { HEARTBEAT_KEY } from '../src/queue/queue.constants.js';
import { RedisService } from '../src/queue/redis.service.js';
import { setupApp } from '../src/setup-app.js';
import { WorkerModule } from '../src/worker.module.js';

describe('health', () => {
  let app: NestExpressApplication;

  const getHealth = () => request(app.getHttpServer()).get('/v1/health');

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    setupApp(app);
    await app.init();
    await app.get(RedisService).client.del(HEARTBEAT_KEY);
  });

  afterAll(() => app.close());

  it('reports the database and redis as up', async () => {
    const response = await getHealth().expect(200);
    const health = healthSchema.parse(response.body);
    expect(health.status).toBe('ok');
    expect(health.checks).toMatchObject({ database: 'up', redis: 'up' });
  });

  it('reports the worker once it has processed a heartbeat job', async () => {
    const module = await Test.createTestingModule({ imports: [WorkerModule] }).compile();
    const worker: INestApplicationContext = await module.init();
    try {
      await vi.waitFor(
        async () => {
          const response = await getHealth();
          expect(healthSchema.parse(response.body).checks.worker).toBe('up');
        },
        { timeout: 40_000, interval: 500 },
      );
    } finally {
      await worker.close();
    }
  }, 45_000);

  it('answers 503 without internal details when the database is down', async () => {
    const spy = vi
      .spyOn(app.get(PrismaService), '$queryRaw')
      .mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
    const response = await getHealth().expect(503);
    spy.mockRestore();
    expect(healthSchema.parse(response.body).checks.database).toBe('down');
    expect(response.text).not.toContain('10.0.0.5');
  });

  it('stays live regardless of dependencies', () =>
    request(app.getHttpServer()).get('/v1/health/live').expect(200, { status: 'ok' }));
});
