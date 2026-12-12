import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { KYC_QUEUE, MESSAGE_QUEUE, SYSTEM_QUEUE } from './queue.constants.js';
import { RedisService } from './redis.service.js';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const url: string = config.get('REDIS_URL', { infer: true });
        return {
          connection: {
            url,
            // Required by BullMQ workers, which block while waiting for jobs.
            maxRetriesPerRequest: null,
          },
          defaultJobOptions: {
            attempts: 5,
            backoff: { type: 'exponential', delay: 2_000 },
            removeOnComplete: 1_000,
            removeOnFail: 5_000,
          },
        };
      },
    }),
    BullModule.registerQueue({ name: SYSTEM_QUEUE }, { name: KYC_QUEUE }, { name: MESSAGE_QUEUE }),
  ],
  providers: [RedisService],
  exports: [RedisService, BullModule],
})
export class QueueModule {}
