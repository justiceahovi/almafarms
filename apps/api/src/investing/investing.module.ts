import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { FundingModule } from '../funding/funding.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { DashboardService } from './dashboard.service.js';
import {
  AgreementController,
  InvestingController,
  InvestmentController,
} from './investing.controller.js';
import { InvestingService } from './investing.service.js';
import { InvestmentService } from './investment.service.js';

@Module({
  imports: [AccountsModule, KycModule, FundingModule],
  controllers: [InvestingController, AgreementController, InvestmentController],
  providers: [DashboardService, InvestingService, InvestmentService],
})
export class InvestingModule {}
