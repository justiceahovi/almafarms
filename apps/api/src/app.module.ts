import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { AccountsModule } from './accounts.module.js';
import { AuditInterceptor } from './audit/audit.interceptor.js';
import { AccessGuard } from './auth/access.js';
import { AppConfigModule } from './config/config.module.js';
import { FundingModule } from './funding/funding.module.js';
import { InvestingModule } from './investing/investing.module.js';
import { HealthModule } from './health/health.module.js';
import { KycModule } from './kyc/kyc.module.js';
import { PayoutModule } from './payouts/payout.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QueueModule } from './queue/queue.module.js';
import { ReportModule } from './reports/report.module.js';
import { SupportModule } from './support/support.module.js';

@Module({
  imports: [
    SentryModule.forRoot(),
    AppConfigModule,
    PrismaModule,
    QueueModule,
    AccountsModule,
    KycModule,
    FundingModule,
    InvestingModule,
    PayoutModule,
    ReportModule,
    SupportModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
