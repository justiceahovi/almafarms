import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import {
  HEARTBEAT_EVERY_MS,
  HEARTBEAT_JOB,
  HEARTBEAT_KEY,
  HEARTBEAT_TTL_SECONDS,
  SYSTEM_QUEUE,
} from './queue.constants.js';
import { RedisService } from './redis.service.js';

/** Runs in the worker process only. */
@Processor(SYSTEM_QUEUE)
export class SystemProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly redis: RedisService,
    @InjectQueue(SYSTEM_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      HEARTBEAT_JOB,
      { every: HEARTBEAT_EVERY_MS },
      { name: HEARTBEAT_JOB, opts: { attempts: 1, removeOnComplete: 10 } },
    );
  }

  async process(job: Job): Promise<void> {
    if (job.name !== HEARTBEAT_JOB) throw new Error(`Unknown system job: ${job.name}`);
    await this.redis.client.set(
      HEARTBEAT_KEY,
      new Date().toISOString(),
      'EX',
      HEARTBEAT_TTL_SECONDS,
    );
  }
}
