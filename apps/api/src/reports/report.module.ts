import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { FundingModule } from '../funding/funding.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { ReportController, StaffReportController } from './report.controller.js';
import { ReportService } from './report.service.js';

@Module({
  imports: [AccountsModule, KycModule, FundingModule],
  controllers: [ReportController, StaffReportController],
  providers: [ReportService],
})
export class ReportModule {}
