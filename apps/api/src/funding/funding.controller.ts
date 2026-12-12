import {
  type BankAccount,
  type Cycle,
  type DepositDetail,
  type DepositPage,
  type Funding,
  type InvestorSummary,
  type Plan,
  type WaitingReceipt,
  bankAccountSchema,
  confirmDepositSchema,
  cycleSchema,
  cycleStatusSchema,
  depositQuerySchema,
  investorSearchSchema,
  matchDepositSchema,
  planActiveSchema,
  planVersionSchema,
  recordDepositSchema,
  refuseSchema,
  returnsVisibleSchema,
} from '@almafarms/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { DocumentService } from '../documents/document.service.js';
import { BankAccountService } from './bank-account.service.js';
import { CycleService } from './cycle.service.js';
import { DepositService } from './deposit.service.js';
import { FundingService } from './funding.service.js';
import { PlanService } from './plan.service.js';

@Roles('investor')
@Controller('me')
export class FundingController {
  constructor(
    private readonly funding: FundingService,
    private readonly limits: RateLimitService,
  ) {}

  @Get('funding')
  overview(@CurrentSession() { user }: SignedIn): Promise<Funding> {
    return this.funding.overview(user);
  }

  /** The body is the file itself. */
  @HttpCode(200)
  @Post('receipts')
  async addReceipt(
    @CurrentSession() { user }: SignedIn,
    @Req() request: Request,
  ): Promise<Funding> {
    await this.limits.hit(`upload:${user.id}`, 40, 60 * 60);
    return this.funding.addReceipt(user, request);
  }
}

@Roles('super_admin')
@Controller('admin')
export class SetupController {
  constructor(
    private readonly cycles: CycleService,
    private readonly plans: PlanService,
    private readonly bankAccount: BankAccountService,
  ) {}

  @Get('cycles')
  listCycles(): Promise<Cycle[]> {
    return this.cycles.list();
  }

  @Post('cycles')
  createCycle(@Body(new ZodPipe(cycleSchema)) body: z.output<typeof cycleSchema>): Promise<Cycle> {
    return this.cycles.create(body);
  }

  @Patch('cycles/:id')
  updateCycle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(cycleSchema)) body: z.output<typeof cycleSchema>,
  ): Promise<Cycle> {
    return this.cycles.update(id, body);
  }

  @HttpCode(200)
  @Post('cycles/:id/status')
  setCycleStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(cycleStatusSchema)) body: z.output<typeof cycleStatusSchema>,
  ): Promise<Cycle> {
    return this.cycles.setStatus(id, body);
  }

  @Get('plans')
  listPlans(): Promise<Plan[]> {
    return this.plans.list();
  }

  @Post('plans/:id/versions')
  editPlan(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(planVersionSchema)) body: z.output<typeof planVersionSchema>,
  ): Promise<Plan> {
    return this.plans.edit(user, id, body);
  }

  @Patch('plans/:id')
  setPlanActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(planActiveSchema)) body: z.output<typeof planActiveSchema>,
  ): Promise<Plan> {
    return this.plans.setActive(id, body.active);
  }

  @Get('returns')
  async returnsVisible(): Promise<{ visible: boolean }> {
    return { visible: await this.plans.returnsVisible() };
  }

  @HttpCode(204)
  @Post('returns')
  setReturnsVisible(
    @Body(new ZodPipe(returnsVisibleSchema)) body: z.output<typeof returnsVisibleSchema>,
  ): Promise<void> {
    return this.plans.setReturnsVisible(body.visible);
  }

  @Get('bank-account')
  async getBankAccount(): Promise<{ account: BankAccount | null }> {
    return { account: await this.bankAccount.get() };
  }

  @HttpCode(200)
  @Post('bank-account')
  setBankAccount(
    @Body(new ZodPipe(bankAccountSchema)) body: z.output<typeof bankAccountSchema>,
  ): Promise<BankAccount> {
    return this.bankAccount.set(body);
  }
}

/** Finance enters deposits. Finance or a super admin is the second person who decides. */
@Roles('finance')
@Controller('admin')
export class DepositController {
  constructor(
    private readonly deposits: DepositService,
    private readonly documents: DocumentService,
    private readonly limits: RateLimitService,
  ) {}

  @Roles('finance', 'super_admin')
  @Get('deposits')
  list(
    @CurrentSession() { user }: SignedIn,
    @Query(new ZodPipe(depositQuerySchema)) query: z.output<typeof depositQuerySchema>,
  ): Promise<DepositPage> {
    return this.deposits.list(user, query);
  }

  @Roles('finance', 'super_admin')
  @Get('deposits/:id')
  open(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DepositDetail> {
    return this.deposits.open(user, id);
  }

  @Post('deposits')
  record(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(recordDepositSchema)) body: z.output<typeof recordDepositSchema>,
  ): Promise<{ id: string }> {
    return this.deposits.record(user, body);
  }

  @HttpCode(204)
  @Post('deposits/:id/match')
  match(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(matchDepositSchema)) body: z.output<typeof matchDepositSchema>,
  ): Promise<void> {
    return this.deposits.match(user, id, body.investorId);
  }

  @Roles('finance', 'super_admin')
  @HttpCode(204)
  @Post('deposits/:id/confirm')
  confirm(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(confirmDepositSchema)) body: z.output<typeof confirmDepositSchema>,
  ): Promise<void> {
    return this.deposits.confirm(user, id, body);
  }

  @Roles('finance', 'super_admin')
  @HttpCode(204)
  @Post('deposits/:id/reject')
  reject(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: z.output<typeof refuseSchema>,
  ): Promise<void> {
    return this.deposits.reject(user, id, body);
  }

  @Get('receipts')
  receipts(@CurrentSession() { user }: SignedIn): Promise<WaitingReceipt[]> {
    return this.deposits.receipts(user);
  }

  /** A receipt that reached the company another way. The body is the file itself. */
  @Post('receipts')
  async addReceipt(
    @CurrentSession() { user }: SignedIn,
    @Req() request: Request,
  ): Promise<{ id: string }> {
    await this.limits.hit(`upload:${user.id}`, 200, 60 * 60);
    const { id } = await this.documents.uploadReceipt(user, request);
    return { id };
  }

  @HttpCode(204)
  @Post('receipts/:id/set-aside')
  closeReceipt(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: z.output<typeof refuseSchema>,
  ): Promise<void> {
    return this.deposits.closeReceipt(user, id, body);
  }

  @Get('investors')
  searchInvestors(
    @Query(new ZodPipe(investorSearchSchema)) query: z.output<typeof investorSearchSchema>,
  ): Promise<InvestorSummary[]> {
    return this.deposits.searchInvestors(query.q);
  }
}
