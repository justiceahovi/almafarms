import { Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth/auth.controller.js';
import { CodeService } from './auth/code.service.js';
import { InvestorAuthService } from './auth/investor-auth.service.js';
import { SessionService } from './auth/session.service.js';
import { StaffAuthService } from './auth/staff-auth.service.js';
import { RateLimitService } from './common/rate-limit.service.js';
import { CryptoService } from './crypto/crypto.service.js';
import { SmsService } from './sms/sms.service.js';
import { AdminController } from './staff/admin.controller.js';
import { StaffService } from './staff/staff.service.js';

@Module({
  controllers: [AuthController, AdminController],
  providers: [
    AuditService,
    CodeService,
    CryptoService,
    InvestorAuthService,
    RateLimitService,
    SessionService,
    SmsService,
    StaffAuthService,
    StaffService,
  ],
  exports: [
    AuditService,
    CodeService,
    CryptoService,
    RateLimitService,
    SessionService,
    StaffService,
  ],
})
export class AccountsModule {}
