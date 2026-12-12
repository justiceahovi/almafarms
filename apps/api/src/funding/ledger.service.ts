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

  /** The balance after each change, oldest first. */
  async history(
    db: Prisma.TransactionClient,
    investorId: string,
  ): Promise<{ at: string; balancePesewas: number }[]> {
    const entries = await db.ledgerEntry.findMany({
      where: { investorId },
      orderBy: { id: 'asc' },
    });
    let balance = 0;
    return entries.map(({ at, amountPesewas }) => {
      balance += Number(amountPesewas);
      return { at: at.toISOString(), balancePesewas: balance };
    });
  }
}
