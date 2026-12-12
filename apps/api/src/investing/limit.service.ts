import type { Cycle, InvestmentLimits } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CycleService } from '../funding/cycle.service.js';
import { LedgerService } from '../funding/ledger.service.js';
import type { InvestorProfile, Prisma } from '../generated/prisma/client.js';
import { latestCheck } from '../kyc/investor-state.js';

/** How much someone may invest. */
@Injectable()
export class LimitService {
  constructor(
    private readonly ledger: LedgerService,
    private readonly cycles: CycleService,
  ) {}

  async of(
    db: Prisma.TransactionClient,
    profile: InvestorProfile,
    cycle: Cycle,
  ): Promise<InvestmentLimits> {
    const investorId = profile.userId;
    const sum = async (where: Prisma.InvestmentWhereInput) => {
      const { _sum } = await db.investment.aggregate({
        where: { investorId, status: { not: 'cancelled' }, ...where },
        _sum: { amountPesewas: true },
      });
      return Number(_sum.amountPesewas ?? 0);
    };
    const yearAgo = new Date();
    yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);

    const cap = await this.setting(db, 'investor_cycle_cap_pesewas');
    const percent = await this.setting(db, 'retail_income_limit_percent');
    const income = Math.floor((Number(profile.annualIncomePesewas ?? 0) * percent) / 100);
    const counted =
      (await sum({ signedAt: { gte: yearAgo } })) + Number(profile.otherCrowdfundingPesewas ?? 0);
    const left = (limit: number, used: number) => Math.max(limit - used, 0);
    return {
      balancePesewas: await this.ledger.balance(db, investorId),
      cap: { pesewas: cap, leftPesewas: left(cap, await sum({ cycleId: cycle.id })) },
      // Staff saw the proof when they approved a qualified investor.
      income:
        profile.investorType === 'qualified'
          ? null
          : { percent, pesewas: income, leftPesewas: left(income, counted) },
      cycleLeftPesewas: left(cycle.targetPesewas, await this.cycles.raised(db, cycle.id)),
    };
  }

  private async setting(db: Prisma.TransactionClient, key: string): Promise<number> {
    const { value } = await db.setting.findUniqueOrThrow({ where: { key } });
    return z.number().nonnegative().parse(value);
  }

  /** Null unless the newest identity check is approved. */
  async approvedProfile(
    db: Prisma.TransactionClient,
    userId: string,
  ): Promise<InvestorProfile | null> {
    const check = await latestCheck(db, userId);
    return check?.status === 'approved'
      ? db.investorProfile.findUnique({ where: { userId } })
      : null;
  }
}
