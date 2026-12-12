import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../config/env.js';

/** Plain Redis commands. BullMQ opens its own connections. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor(config: ConfigService<Env, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      // Fail a command quickly when Redis is down, so health checks answer instead of hanging.
      maxRetriesPerRequest: 1,
      commandTimeout: 3_000,
    });
    const logger = new Logger(RedisService.name);
    this.client.on('error', (error: Error) => logger.warn(error.message));
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
