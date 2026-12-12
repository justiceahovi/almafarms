import {
  type AccountToCheck,
  type CodeSent,
  type DuePage,
  type EarningRunDetail,
  type EarningsOverview,
  type MyPayouts,
  type PayoutAccountInput,
  type PayoutDetail,
  type PayoutPage,
  calculateEarningsSchema,
  confirmDepositSchema,
  dueQuerySchema,
  payoutAccountSchema,
  payoutQuerySchema,
  recordPayoutSchema,
  refuseSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { NotAudited } from '../audit/audit.interceptor.js';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { EarningsService } from './earnings.service.js';
import { PayoutAccountService } from './payout-account.service.js';
import { PayoutService } from './payout.service.js';

type Refusal = z.output<typeof refuseSchema>;
type Remark = z.output<typeof confirmDepositSchema>;

@Roles('investor')
@Controller('me')
export class MyPayoutController {
  constructor(
    private readonly payouts: PayoutService,
    private readonly accounts: PayoutAccountService,
  ) {}

  @Get('payouts')
  overview(@CurrentSession() { user }: SignedIn): Promise<MyPayouts> {
    return this.payouts.mine(user);
  }

  @NotAudited('Nothing changes until the code is entered')
  @HttpCode(200)
  @Post('payout-account/code')
  requestCode(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(payoutAccountSchema)) body: PayoutAccountInput,
  ): Promise<CodeSent> {
    return this.accounts.requestCode(user, body);
  }

  @Post('payout-account')
  async add(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(verifyCodeSchema)) body: z.output<typeof verifyCodeSchema>,
  ): Promise<MyPayouts> {
    await this.accounts.add(user, body);
    return this.payouts.mine(user);
  }
}

/** Finance enters payments and earnings. Another Finance person or a super admin approves them. */
@Roles('finance', 'super_admin')
@Controller('admin')
export class PayoutController {
  constructor(
    private readonly payouts: PayoutService,
    private readonly accounts: PayoutAccountService,
    private readonly earnings: EarningsService,
  ) {}

  @Get('payouts')
  list(
    @CurrentSession() { user }: SignedIn,
    @Query(new ZodPipe(payoutQuerySchema)) query: z.output<typeof payoutQuerySchema>,
  ): Promise<PayoutPage> {
    return this.payouts.list(user, query);
  }

  @Get('payouts/due')
  due(
    @Query(new ZodPipe(dueQuerySchema)) query: z.output<typeof dueQuerySchema>,
  ): Promise<DuePage> {
    return this.payouts.due(query);
  }

  @Get('payouts/:id')
  open(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PayoutDetail> {
    return this.payouts.open(user, id);
  }

  @Roles('finance')
  @Post('payouts')
  record(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(recordPayoutSchema)) body: z.output<typeof recordPayoutSchema>,
  ): Promise<{ id: string }> {
    return this.payouts.record(user, body);
  }

  @HttpCode(204)
  @Post('payouts/:id/approve')
  approve(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(confirmDepositSchema)) body: Remark,
  ): Promise<void> {
    return this.payouts.approve(user, id, body);
  }

  @HttpCode(204)
  @Post('payouts/:id/reject')
  reject(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: Refusal,
  ): Promise<void> {
    return this.payouts.reject(user, id, body);
  }

  @Get('payout-accounts')
  accountsToCheck(): Promise<AccountToCheck[]> {
    return this.accounts.waiting();
  }

  @HttpCode(204)
  @Post('payout-accounts/:id/verify')
  verifyAccount(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.accounts.verify(user, id);
  }

  @HttpCode(204)
  @Post('payout-accounts/:id/reject')
  refuseAccount(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: Refusal,
  ): Promise<void> {
    return this.accounts.refuse(user, id, body);
  }

  @Get('earnings')
  earningsOverview(): Promise<EarningsOverview> {
    return this.earnings.overview();
  }

  @Get('earnings/:id')
  openEarnings(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EarningRunDetail> {
    return this.earnings.open(user, id);
  }

  @Roles('finance')
  @Post('earnings')
  calculate(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(calculateEarningsSchema)) body: z.output<typeof calculateEarningsSchema>,
  ): Promise<{ id: string }> {
    return this.earnings.calculate(user, body);
  }

  @HttpCode(204)
  @Post('earnings/:id/approve')
  approveEarnings(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(confirmDepositSchema)) body: Remark,
  ): Promise<void> {
    return this.earnings.approve(user, id, body);
  }

  @HttpCode(204)
  @Post('earnings/:id/reject')
  rejectEarnings(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: Refusal,
  ): Promise<void> {
    return this.earnings.reject(user, id, body);
  }
}
