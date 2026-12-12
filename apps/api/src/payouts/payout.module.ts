import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { FundingModule } from '../funding/funding.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { EarningsService } from './earnings.service.js';
import { PayoutAccountService } from './payout-account.service.js';
import { MyPayoutController, PayoutController } from './payout.controller.js';
import { PayoutService } from './payout.service.js';

@Module({
  imports: [AccountsModule, KycModule, FundingModule],
  controllers: [MyPayoutController, PayoutController],
  providers: [EarningsService, PayoutAccountService, PayoutService],
})
export class PayoutModule {}
