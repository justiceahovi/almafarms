import { Module } from '@nestjs/common';
import { SentryModule } from '@sentry/nestjs/setup';
import { AuditService } from './audit/audit.service.js';
import { AppConfigModule } from './config/config.module.js';
import { CryptoService } from './crypto/crypto.service.js';
import { CycleService } from './funding/cycle.service.js';
import { LedgerService } from './funding/ledger.service.js';
import { PlanService } from './funding/plan.service.js';
import { LimitService } from './investing/limit.service.js';
import { KycProcessor } from './kyc/kyc.processor.js';
import { KycProvider } from './kyc/kyc-provider.js';
import { DeliveryService } from './notifications/delivery.service.js';
import { EmailService } from './notifications/email.service.js';
import { MessageProcessor } from './notifications/message.processor.js';
import { NotificationService } from './notifications/notification.service.js';
import { PushService } from './notifications/push.service.js';
import { ReminderService } from './notifications/reminder.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QueueModule } from './queue/queue.module.js';
import { SystemProcessor } from './queue/system.processor.js';

@Module({
  imports: [SentryModule.forRoot(), AppConfigModule, PrismaModule, QueueModule],
  providers: [
    AuditService,
    CryptoService,
    CycleService,
    DeliveryService,
    EmailService,
    KycProcessor,
    KycProvider,
    LedgerService,
    LimitService,
    MessageProcessor,
    NotificationService,
    PlanService,
    PushService,
    ReminderService,
    SystemProcessor,
  ],
})
export class WorkerModule {}
