import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

/** Rows in one INSERT, well below what Postgres accepts. */
const CHUNK = 2_000;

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

  /** What they can still use. Payments that wait for a second person are already taken off. */
  async balance(db: Prisma.TransactionClient, investorId: string): Promise<number> {
    const [row] = await db.$queryRaw<{ pesewas: bigint }[]>`
      SELECT available_pesewas(${investorId}::uuid) AS pesewas`;
    return Number(row?.pesewas ?? 0);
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

  /** Gives investments that ended back to the balance, with what they earned. */
  async creditEarnings(
    db: Prisma.TransactionClient,
    earnings: { id: string; investorId: string; capitalPesewas: bigint; amountPesewas: bigint }[],
    staffId: string,
  ): Promise<void> {
    const rows = earnings.flatMap(({ id, investorId, capitalPesewas, amountPesewas }) => {
      const row = { investorId, earningId: id, createdBy: staffId };
      return [
        { ...row, type: 'capital' as const, amountPesewas: capitalPesewas },
        // A very small amount can round to nothing.
        ...(amountPesewas > 0n ? [{ ...row, type: 'earnings' as const, amountPesewas }] : []),
      ];
    });
    for (let start = 0; start < rows.length; start += CHUNK) {
      await db.ledgerEntry.createMany({ data: rows.slice(start, start + CHUNK) });
    }
  }

  /** The database refuses anything but an approved payment. */
  async payOut(
    db: Prisma.TransactionClient,
    payout: { id: string; investorId: string; amountPesewas: bigint },
    staffId: string,
  ): Promise<void> {
    await db.ledgerEntry.create({
      data: {
        investorId: payout.investorId,
        type: 'payout',
        amountPesewas: -payout.amountPesewas,
        payoutId: payout.id,
        createdBy: staffId,
      },
    });
  }

  /**
   * Balance and investments together, after each change, oldest first. Investing moves money
   * between the two, and so does the end of an investment, so neither changes the total.
   */
  async history(
    db: Prisma.TransactionClient,
    investorId: string,
  ): Promise<{ at: string; totalPesewas: number }[]> {
    const entries = await db.ledgerEntry.findMany({
      where: { investorId, type: { in: ['deposit', 'adjustment', 'earnings'] } },
      orderBy: { id: 'asc' },
    });
    // Payments count from the day they were recorded, like in the balance.
    const payouts = await db.payout.findMany({
      where: { investorId, status: { not: 'rejected' } },
      orderBy: { id: 'asc' },
    });
    const changes = [
      ...entries,
      ...payouts.map(({ recordedAt, amountPesewas }) => ({
        at: recordedAt,
        amountPesewas: -amountPesewas,
      })),
    ].sort((one, other) => one.at.getTime() - other.at.getTime());
    const history: { at: string; totalPesewas: number }[] = [];
    let total = 0;
    for (const { at, amountPesewas } of changes) {
      total += Number(amountPesewas);
      // The earnings of one cycle are written together, and shown as one step.
      if (history.at(-1)?.at === at.toISOString()) history.pop();
      history.push({ at: at.toISOString(), totalPesewas: total });
    }
    return history;
  }
}
