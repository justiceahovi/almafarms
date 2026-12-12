import type { Health } from '@almafarms/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HEARTBEAT_KEY } from '../queue/queue.constants.js';
import { RedisService } from '../queue/redis.service.js';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async check(): Promise<Health> {
    const [database, redis, worker] = await Promise.all([
      this.probe('database', async () => {
        await this.prisma.$queryRaw`SELECT 1`;
        return true;
      }),
      this.probe('redis', async () => (await this.redis.client.ping()) === 'PONG'),
      this.probe('worker', async () => (await this.redis.client.exists(HEARTBEAT_KEY)) === 1),
    ]);
    return {
      status: database === 'up' && redis === 'up' ? 'ok' : 'error',
      version: this.config.get('APP_VERSION', { infer: true }),
      checks: { database, redis, worker },
    };
  }

  /** The endpoint is public, so failure details go to the log and never into the response. */
  private async probe(name: string, run: () => Promise<boolean>): Promise<'up' | 'down'> {
    try {
      return (await run()) ? 'up' : 'down';
    } catch (error) {
      this.logger.warn(
        `${name} check failed: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      return 'down';
    }
  }
}
