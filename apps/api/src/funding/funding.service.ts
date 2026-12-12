import type { Funding } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { conflict } from '../common/errors.js';
import { DocumentService } from '../documents/document.service.js';
import type { User } from '../generated/prisma/client.js';
import { latestCheck } from '../kyc/investor-state.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BankAccountService } from './bank-account.service.js';
import { CycleService, toDay } from './cycle.service.js';
import { waitingReceipts } from './deposit.service.js';
import { LedgerService } from './ledger.service.js';

const MAX_WAITING_RECEIPTS = 10;

/** What the investor sees of their money. */
@Injectable()
export class FundingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly bankAccount: BankAccountService,
    private readonly cycles: CycleService,
    private readonly documents: DocumentService,
  ) {}

  async overview({ id }: User): Promise<Funding> {
    const [depositReference, bankAccount, cycle, money] = await Promise.all([
      this.reference(id),
      this.bankAccount.get(),
      this.cycles.current(),
      // Read at one moment, so a deposit is never shown as both arriving and credited.
      this.prisma.$transaction(
        async (db) => ({
          balance: await this.ledger.balance(db, id),
          invested: await db.investment.aggregate({
            where: { investorId: id, status: 'active' },
            _sum: { amountPesewas: true },
          }),
          history: await this.ledger.history(db, id),
          deposits: await db.deposit.findMany({
            where: { investorId: id, status: { in: ['recorded', 'confirmed'] } },
            orderBy: { id: 'desc' },
          }),
          receipts: await db.document.findMany({
            where: { ...waitingReceipts, ownerId: id },
            orderBy: { id: 'desc' },
          }),
        }),
        { isolationLevel: 'RepeatableRead' },
      ),
    ]);
    const deposits = money.deposits.map((deposit) => ({
      id: deposit.id,
      amountPesewas: Number(deposit.amountPesewas),
      paidOn: toDay(deposit.paidOn),
      status: deposit.status as 'recorded' | 'confirmed',
    }));
    return {
      depositReference,
      bankAccount: depositReference ? bankAccount : null,
      balancePesewas: money.balance,
      investedPesewas: Number(money.invested._sum.amountPesewas ?? 0),
      arrivingPesewas: deposits
        .filter(({ status }) => status === 'recorded')
        .reduce((sum, { amountPesewas }) => sum + amountPesewas, 0),
      deposits,
      receipts: money.receipts.map(({ id, createdAt }) => ({
        id,
        uploadedAt: createdAt.toISOString(),
      })),
      history: money.history,
      cycle: cycle && { name: cycle.name, opensOn: cycle.opensOn, closesOn: cycle.closesOn },
    };
  }

  async addReceipt(user: User, body: AsyncIterable<Buffer>): Promise<Funding> {
    if (!(await this.reference(user.id))) {
      throw conflict('not_verified', 'Verify your identity before you send money');
    }
    const waiting = await this.prisma.document.count({
      where: { ...waitingReceipts, ownerId: user.id },
    });
    if (waiting >= MAX_WAITING_RECEIPTS) {
      throw conflict('too_many_receipts', 'We are still checking your other receipts.');
    }
    await this.documents.uploadReceipt(user, body);
    return this.overview(user);
  }

  private async reference(userId: string): Promise<string | null> {
    const [check, profile] = await Promise.all([
      latestCheck(this.prisma, userId),
      this.prisma.investorProfile.findUnique({ where: { userId } }),
    ]);
    return check?.status === 'approved' ? (profile?.depositReference ?? null) : null;
  }
}
