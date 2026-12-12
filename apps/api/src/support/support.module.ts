import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { StaffSupportController, SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [AccountsModule, KycModule],
  controllers: [SupportController, StaffSupportController],
  providers: [SupportService],
})
export class SupportModule {}
