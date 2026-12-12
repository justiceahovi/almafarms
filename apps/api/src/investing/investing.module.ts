import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { FundingModule } from '../funding/funding.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { DashboardService } from './dashboard.service.js';
import { InvestingController, InvestmentController } from './investing.controller.js';
import { InvestingService } from './investing.service.js';
import { LimitService } from './limit.service.js';
import { InvestmentService } from './investment.service.js';

@Module({
  imports: [AccountsModule, KycModule, FundingModule],
  controllers: [InvestingController, InvestmentController],
  providers: [DashboardService, InvestingService, InvestmentService, LimitService],
})
export class InvestingModule {}
