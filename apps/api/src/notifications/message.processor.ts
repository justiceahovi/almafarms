import { today } from '@almafarms/shared';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import {
  DELIVER_EVERY_MS,
  DELIVER_JOB,
  MESSAGE_QUEUE,
  REMIND_EVERY_MS,
  REMIND_JOB,
} from '../queue/queue.constants.js';
import { RedisService } from '../queue/redis.service.js';
import { DeliveryService } from './delivery.service.js';
import { ReminderService } from './reminder.service.js';

/** In Ghana time, which is UTC. Nobody wants a reminder at night. */
const REMIND_FROM_HOUR = 9;
const REMIND_UNTIL_HOUR = 19;

/** Runs in the worker process only. */
@Processor(MESSAGE_QUEUE)
export class MessageProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly delivery: DeliveryService,
    private readonly reminders: ReminderService,
    private readonly redis: RedisService,
    @InjectQueue(MESSAGE_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    const opts = { attempts: 1, removeOnComplete: 10, removeOnFail: 100 };
    for (const [name, every] of [
      [DELIVER_JOB, DELIVER_EVERY_MS],
      [REMIND_JOB, REMIND_EVERY_MS],
    ] as const) {
      await this.queue.upsertJobScheduler(name, { every }, { name, opts });
    }
  }

  async process(job: Job): Promise<void> {
    if (job.name === DELIVER_JOB) return this.delivery.run();
    if (job.name === REMIND_JOB) return this.remindOnce(new Date());
    throw new Error(`Unknown message job: ${job.name}`);
  }

  /** Looked at often and done once a day, so a worker that was off at 9 catches up. */
  private async remindOnce(now: Date): Promise<void> {
    const hour = now.getUTCHours();
    if (hour < REMIND_FROM_HOUR || hour >= REMIND_UNTIL_HOUR) return;
    const key = `reminders:${today(now)}`;
    if (await this.redis.client.exists(key)) return;
    await this.reminders.run();
    await this.redis.client.set(key, '1', 'EX', 2 * 24 * 60 * 60);
  }
}
