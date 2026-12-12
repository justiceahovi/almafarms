import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

/** The only place that reads or writes investors' money. */
@Injectable()
export class LedgerService {
  /**
   * Makes changes to one investor's money wait for each other until the transaction ends. Take
   * it before reading a balance that decides anything.
   */
  async lock(db: Prisma.TransactionClient, investorId: string): Promise<void> {
    await db.$queryRaw`SELECT 1 FROM users WHERE id = ${investorId}::uuid FOR UPDATE`;
  }

  async balance(db: Prisma.TransactionClient, investorId: string): Promise<number> {
    const { _sum } = await db.ledgerEntry.aggregate({
      where: { investorId },
      _sum: { amountPesewas: true },
    });
    return Number(_sum.amountPesewas ?? 0);
  }

  /** The database refuses a credit that does not match a confirmed deposit. */
  async creditDeposit(
    db: Prisma.TransactionClient,
    deposit: { id: string; investorId: string; amountPesewas: bigint },
    staffId: string,
  ): Promise<void> {
    await db.ledgerEntry.create({
      data: {
        investorId: deposit.investorId,
        type: 'deposit',
        amountPesewas: deposit.amountPesewas,
        depositId: deposit.id,
        createdBy: staffId,
      },
    });
  }

  /** Takes the money for new investments. The database refuses more than the balance. */
  async payInvestments(
    db: Prisma.TransactionClient,
    investments: { id: string; investorId: string; amountPesewas: bigint }[],
  ): Promise<void> {
    await db.ledgerEntry.createMany({
      data: investments.map(({ id, investorId, amountPesewas }) => ({
        investorId,
        type: 'investment' as const,
        amountPesewas: -amountPesewas,
        investmentId: id,
        createdBy: investorId,
      })),
    });
  }

  /** Gives the money of a cancelled investment back to the balance. */
  async refundInvestment(
    db: Prisma.TransactionClient,
    investment: { id: string; investorId: string; amountPesewas: bigint },
    staffId: string,
  ): Promise<void> {
    await db.ledgerEntry.create({
      data: {
        investorId: investment.investorId,
        type: 'refund',
        amountPesewas: investment.amountPesewas,
        investmentId: investment.id,
        createdBy: staffId,
      },
    });
  }

  /**
   * Balance and investments together, after each change, oldest first. Investing moves money
   * between the two, so it does not change the total.
   */
  async history(
    db: Prisma.TransactionClient,
    investorId: string,
  ): Promise<{ at: string; totalPesewas: number }[]> {
    const entries = await db.ledgerEntry.findMany({
      where: { investorId, investmentId: null },
      orderBy: { id: 'asc' },
    });
    let total = 0;
    return entries.map(({ at, amountPesewas }) => {
      total += Number(amountPesewas);
      return { at: at.toISOString(), totalPesewas: total };
    });
  }
}
