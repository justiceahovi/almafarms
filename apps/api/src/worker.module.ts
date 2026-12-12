import { Module } from '@nestjs/common';
import { SentryModule } from '@sentry/nestjs/setup';
import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QueueModule } from './queue/queue.module.js';
import { SystemProcessor } from './queue/system.processor.js';

@Module({
  imports: [SentryModule.forRoot(), AppConfigModule, PrismaModule, QueueModule],
  providers: [SystemProcessor],
})
export class WorkerModule {}
