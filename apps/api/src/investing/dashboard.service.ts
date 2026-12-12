import type { Dashboard } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { CycleService } from '../funding/cycle.service.js';
import { PlanService } from '../funding/plan.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface PlanRow {
  planId: string;
  investors: number;
  investments: number;
  amountPesewas: bigint;
}

/** Totals only, so every role may see them. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cycles: CycleService,
    private readonly plans: PlanService,
  ) {}

  /** Read at one moment, so the numbers add up. */
  overview(): Promise<Dashboard> {
    return this.prisma.$transaction(
      async (db) => {
        const [money] = await db.$queryRaw<{ pesewas: bigint; investors: number }[]>`
          SELECT coalesce(sum(balance), 0)::bigint AS pesewas, count(*)::int AS investors
          FROM (SELECT available_pesewas(id) AS balance FROM users WHERE role = 'investor') people
          WHERE balance > 0`;
        return {
          cycle: await this.cycle(db),
          uninvested: { pesewas: Number(money?.pesewas ?? 0), investors: money?.investors ?? 0 },
          waiting: {
            kyc: await db.kycCheck.count({ where: { status: 'pending' } }),
            deposits: await db.deposit.count({ where: { status: 'recorded' } }),
            unmatched: await db.deposit.count({ where: { status: 'unmatched' } }),
            cancellations: await db.investmentCancellation.count({
              where: { status: 'requested' },
            }),
            payouts: await db.payout.count({ where: { status: 'recorded' } }),
            payoutAccounts: await db.payoutAccount.count({ where: { status: 'pending' } }),
            earnings: await db.earningRun.count({ where: { status: 'calculated' } }),
            tickets: await db.supportTicket.count({ where: { status: 'open' } }),
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async cycle(db: Prisma.TransactionClient): Promise<Dashboard['cycle']> {
    const cycles = await this.cycles.list(db);
    const cycle =
      cycles.find(({ status }) => status === 'open') ??
      cycles.find(({ status }) => status !== 'draft');
    if (!cycle) return null;

    const rows = await db.$queryRaw<PlanRow[]>`
      SELECT v.plan_id AS "planId", count(DISTINCT i.investor_id)::int AS investors,
        count(*)::int AS investments, sum(i.amount_pesewas)::bigint AS "amountPesewas"
      FROM investments i JOIN plan_versions v ON v.id = i.plan_version_id
      WHERE i.cycle_id = ${cycle.id}::uuid AND i.status <> 'cancelled'
      GROUP BY v.plan_id`;
    // One person can be in several plans, so the plans' numbers cannot be added up.
    const investors = await db.user.count({
      where: { investments: { some: { cycleId: cycle.id, status: { not: 'cancelled' } } } },
    });
    const byPlan = new Map(rows.map((row) => [row.planId, row]));
    const plans = (await this.plans.list(db))
      .filter(({ id, active }) => active || byPlan.has(id))
      .map(({ id, name }) => ({
        id,
        name,
        investors: byPlan.get(id)?.investors ?? 0,
        investments: byPlan.get(id)?.investments ?? 0,
        amountPesewas: Number(byPlan.get(id)?.amountPesewas ?? 0),
      }));
    return {
      ...cycle,
      raisedPesewas: plans.reduce((sum, { amountPesewas }) => sum + amountPesewas, 0),
      investors,
      plans,
    };
  }
}
