import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { BankAccountService } from './bank-account.service.js';
import { CycleService } from './cycle.service.js';
import { DepositService } from './deposit.service.js';
import { DepositController, FundingController, SetupController } from './funding.controller.js';
import { FundingService } from './funding.service.js';
import { LedgerService } from './ledger.service.js';
import { PlanService } from './plan.service.js';

@Module({
  imports: [AccountsModule, KycModule],
  controllers: [FundingController, SetupController, DepositController],
  providers: [
    BankAccountService,
    CycleService,
    DepositService,
    FundingService,
    LedgerService,
    PlanService,
  ],
  exports: [CycleService, LedgerService, PlanService],
})
export class FundingModule {}
