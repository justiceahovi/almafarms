import {
  type DuePage,
  type MyPayouts,
  type PayoutDetail,
  type PayoutItem,
  type PayoutPage,
  type PayoutWaiting,
  type confirmDepositSchema,
  type dueQuerySchema,
  maskedAccount,
  payoutNumber,
  type payoutQuerySchema,
  type recordPayoutSchema,
  type refuseSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import { isDuplicate } from '../common/prisma-errors.js';
import { toDay } from '../funding/cycle.service.js';
import { nameOf, toInvestor } from '../funding/investor-summary.js';
import { LedgerService } from '../funding/ledger.service.js';
import type { Payout, Prisma, User } from '../generated/prisma/client.js';
import { latestCheck } from '../kyc/investor-state.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PayoutAccountService, toAccount } from './payout-account.service.js';

const PAGE = 50;
const withPeople = {
  investor: { include: { profile: true } },
  account: true,
  recorder: true,
} as const;

const toItem = (
  payout: Prisma.PayoutGetPayload<{ include: typeof withPeople }>,
  staff: User,
): PayoutItem => ({
  id: payout.id,
  number: payout.number,
  investor: toInvestor(payout.investor),
  account: toAccount(payout.account),
  amountPesewas: Number(payout.amountPesewas),
  paidOn: toDay(payout.paidOn),
  reference: payout.reference,
  status: payout.status,
  recordedBy: nameOf(payout.recorder),
  recordedAt: payout.recordedAt.toISOString(),
  canApprove: payout.status === 'recorded' && payout.recordedBy !== staff.id,
});

/** Finance pays outside the app, records it here, and a second person approves it. */
@Injectable()
export class PayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly accounts: PayoutAccountService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** What the investor sees. */
  async mine({ id: investorId }: User): Promise<MyPayouts> {
    const [check, accounts, payouts, runs] = await Promise.all([
      latestCheck(this.prisma, investorId),
      this.accounts.of(this.prisma, investorId),
      this.prisma.payout.findMany({
        where: { investorId, status: { not: 'rejected' } },
        orderBy: { id: 'desc' },
        include: { account: true },
      }),
      this.prisma.earningRun.findMany({
        where: { status: 'approved', earnings: { some: { investment: { investorId } } } },
        orderBy: { decidedAt: 'desc' },
        include: {
          cycle: true,
          earnings: {
            where: { investment: { investorId } },
            orderBy: { investmentId: 'asc' },
            include: { investment: { include: { planVersion: true } } },
          },
        },
      }),
    ]);
    return {
      canAdd: check?.status === 'approved',
      ...accounts,
      payouts: payouts.map((payout) => ({
        id: payout.id,
        number: payout.number,
        amountPesewas: Number(payout.amountPesewas),
        paidOn: toDay(payout.paidOn),
        status: payout.status === 'approved' ? 'approved' : 'recorded',
        account: maskedAccount(payout.account),
        reference: payout.reference,
      })),
      statements: runs.map((run) => {
        const lines = run.earnings.map((earning) => ({
          investmentId: earning.investmentId,
          number: earning.investment.number,
          planName: earning.investment.planVersion.name,
          capitalPesewas: Number(earning.capitalPesewas),
          rateBasisPoints: earning.rateBasisPoints,
          earningsPesewas: Number(earning.amountPesewas),
        }));
        return {
          id: run.id,
          cycleName: run.cycle.name,
          at: (run.decidedAt ?? run.calculatedAt).toISOString(),
          capitalPesewas: lines.reduce((sum, line) => sum + line.capitalPesewas, 0),
          earningsPesewas: lines.reduce((sum, line) => sum + line.earningsPesewas, 0),
          lines,
        };
      }),
    };
  }

  /** Everyone with money in their balance, and where it can go. */
  async due({ after }: z.output<typeof dueQuerySchema>): Promise<DuePage> {
    const rows = await this.prisma.$queryRaw<{ id: string; balance: bigint }[]>`
      SELECT id, balance
      FROM (SELECT id, available_pesewas(id) AS balance FROM users WHERE role = 'investor') people
      WHERE balance > 0 AND (${after ?? null}::uuid IS NULL OR id > ${after ?? null}::uuid)
      ORDER BY id LIMIT ${PAGE + 1}`;
    const [total] = await this.prisma.$queryRaw<{ pesewas: bigint; investors: number }[]>`
      SELECT coalesce(sum(balance), 0)::bigint AS pesewas, count(*)::int AS investors
      FROM (SELECT available_pesewas(id) AS balance FROM users WHERE role = 'investor') people
      WHERE balance > 0`;
    const page = rows.slice(0, PAGE);
    const users = await this.prisma.user.findMany({
      where: { id: { in: page.map(({ id }) => id) } },
      orderBy: { id: 'asc' },
      include: { profile: true, payoutAccounts: { where: { status: 'verified' }, take: 1 } },
    });
    const balances = new Map(page.map(({ id, balance }) => [id, Number(balance)]));
    return {
      items: users.map((user) => ({
        investor: toInvestor(user),
        balancePesewas: balances.get(user.id) ?? 0,
        account: user.payoutAccounts[0] ? toAccount(user.payoutAccounts[0]) : null,
      })),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      total: { pesewas: Number(total?.pesewas ?? 0), investors: total?.investors ?? 0 },
      waiting: await this.waiting(),
    };
  }

  /** Those waiting for someone oldest first, decided ones newest first. */
  async list(
    staff: User,
    { status, after }: z.output<typeof payoutQuerySchema>,
  ): Promise<PayoutPage> {
    const oldestFirst = status === 'recorded';
    const rows = await this.prisma.payout.findMany({
      where: { status, ...(after && { id: oldestFirst ? { gt: after } : { lt: after } }) },
      orderBy: { id: oldestFirst ? 'asc' : 'desc' },
      take: PAGE + 1,
      include: withPeople,
    });
    const page = rows.slice(0, PAGE);
    return {
      items: page.map((row) => toItem(row, staff)),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      waiting: await this.waiting(),
    };
  }

  async open(staff: User, id: string): Promise<PayoutDetail> {
    const payout = await this.prisma.payout.findUnique({
      where: { id },
      include: { ...withPeople, decider: true },
    });
    if (!payout) throw notFound('No such payment');
    return {
      ...toItem(payout, staff),
      decidedBy: payout.decider && nameOf(payout.decider),
      decidedAt: payout.decidedAt?.toISOString() ?? null,
      note: payout.note,
      balancePesewas: await this.ledger.balance(this.prisma, payout.investorId),
    };
  }

  /** Takes the money from what the investor can use straight away, because it has left already. */
  async record(staff: User, input: z.output<typeof recordPayoutSchema>): Promise<{ id: string }> {
    const { investorId, accountId, amountPesewas, paidOn, reference } = input;
    try {
      return await this.prisma.$transaction(async (db) => {
        await this.ledger.lock(db, investorId);
        const account = await db.payoutAccount.findFirst({
          where: { id: accountId, userId: investorId, status: 'verified' },
        });
        if (!account) {
          throw conflict(
            'account_changed',
            'The payout account of this investor has changed. Reload the page.',
          );
        }
        const same = await db.payout.findFirst({
          where: { reference, status: { not: 'rejected' } },
        });
        if (same) {
          throw conflict(
            'already_recorded',
            `This reference is already recorded as ${payoutNumber(same.number)}.`,
          );
        }
        if ((await this.ledger.balance(db, investorId)) < amountPesewas) {
          throw conflict('balance_too_low', 'This is more than the investor has in their balance.');
        }
        const payout = await db.payout.create({
          data: {
            investorId,
            payoutAccountId: accountId,
            amountPesewas: BigInt(amountPesewas),
            paidOn: new Date(paidOn),
            reference,
            recordedBy: staff.id,
          },
        });
        await this.log(db, 'payout.recorded', payout, {
          amountPesewas,
          paidOn,
          reference,
          account: maskedAccount(account),
        });
        return { id: payout.id };
      });
    } catch (error) {
      if (isDuplicate(error)) {
        throw conflict('already_recorded', 'This payment was just recorded by someone.');
      }
      throw error;
    }
  }

  /** The second person. The investor is told, and the ledger takes the money. */
  async approve(
    staff: User,
    id: string,
    { note }: z.output<typeof confirmDepositSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const payout = await this.lock(db, id);
      if (payout.recordedBy === staff.id) {
        throw conflict(
          'second_person',
          'You recorded this payment, so someone else has to approve it.',
        );
      }
      await db.payout.update({
        where: { id },
        data: {
          status: 'approved',
          decidedBy: staff.id,
          decidedAt: new Date(),
          note: note || null,
        },
      });
      await this.ledger.payOut(db, payout, staff.id);
      const amountPesewas = Number(payout.amountPesewas);
      await this.log(db, 'payout.approved', payout, {
        amountPesewas,
        balancePesewas: await this.ledger.balance(db, payout.investorId),
        ...(note && { note }),
      });
      await this.notifications.add(db, payout.investorId, 'payout_sent', {
        amountPesewas,
        account: maskedAccount(payout.account),
      });
    });
  }

  /** Also for the person who recorded it. The money is back in the balance. */
  async reject(staff: User, id: string, { reason }: z.output<typeof refuseSchema>): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const payout = await this.lock(db, id);
      await db.payout.update({
        where: { id },
        data: { status: 'rejected', decidedBy: staff.id, decidedAt: new Date(), note: reason },
      });
      await this.log(db, 'payout.rejected', payout, { reason });
    });
  }

  private async waiting(): Promise<PayoutWaiting> {
    const [payouts, accounts] = await Promise.all([
      this.prisma.payout.count({ where: { status: 'recorded' } }),
      this.prisma.payoutAccount.count({ where: { status: 'pending' } }),
    ]);
    return { payouts, accounts };
  }

  private async lock(db: Prisma.TransactionClient, id: string) {
    const found = await db.payout.findUnique({ where: { id } });
    if (!found) throw notFound('No such payment');
    await this.ledger.lock(db, found.investorId);
    const payout = await db.payout.findUniqueOrThrow({ where: { id }, include: { account: true } });
    if (payout.status !== 'recorded') {
      throw conflict('payout_changed', 'Someone has already decided this. Reload the page.');
    }
    return payout;
  }

  private log(
    db: Prisma.TransactionClient,
    action: string,
    { number, investorId }: Pick<Payout, 'number' | 'investorId'>,
    after: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(db, {
      action,
      entity: 'user',
      entityId: investorId,
      after: { payout: payoutNumber(number), ...after },
    });
  }
}
