import {
  type EarningRunDetail,
  type EarningRunItem,
  type EarningsOverview,
  type PlanToSettle,
  type calculateEarningsSchema,
  type confirmDepositSchema,
  earningsOn,
  type refuseSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { CycleService } from '../funding/cycle.service.js';
import { nameOf } from '../funding/investor-summary.js';
import { LedgerService } from '../funding/ledger.service.js';
import { type EarningRun, Prisma, type User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Rows in one INSERT, well below what Postgres accepts. */
const CHUNK = 2_000;
const MAX_LINES = 500;
/** Every investment of a cycle changes at once. */
const TIMEOUT_MS = 120_000;

const withPeople = { cycle: true, calculator: true, decider: true } as const;
type RunWithPeople = Prisma.EarningRunGetPayload<{ include: typeof withPeople }>;

interface Totals {
  runId: string;
  investments: number;
  investors: number;
  capital: bigint;
  earnings: bigint;
}

/**
 * Ends a cycle. Each plan has a fixed return for the whole cycle: the investor gets their
 * investment back with that percentage on top, after a second person has approved it.
 */
@Injectable()
export class EarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly cycles: CycleService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async overview(): Promise<EarningsOverview> {
    const cycles = await this.prisma.cycle.findMany({
      where: {
        status: 'closed',
        investments: { some: { status: 'active' } },
        earningRuns: { none: { status: { not: 'rejected' } } },
      },
      orderBy: { closesOn: 'asc' },
    });
    const runs = await this.prisma.earningRun.findMany({
      orderBy: { id: 'desc' },
      take: 50,
      include: withPeople,
    });
    return {
      ready: await Promise.all(
        cycles.map(async ({ id, name }) => ({
          cycleId: id,
          cycleName: name,
          cancelling: await this.cancelling(this.prisma, id),
          plans: await this.plansIn(this.prisma, id),
        })),
      ),
      runs: await this.withTotals(runs),
    };
  }

  async open(staff: User, id: string): Promise<EarningRunDetail> {
    const run = await this.prisma.earningRun.findUnique({ where: { id }, include: withPeople });
    if (!run) throw notFound('No such calculation');
    const [item] = await this.withTotals([run]);
    if (!item) throw notFound('No such calculation');
    const [plans, lines] = await Promise.all([
      this.prisma.$queryRaw<
        {
          planName: string;
          version: number;
          rateBasisPoints: number;
          rateSigned: boolean;
          investments: number;
          capital: bigint;
          earnings: bigint;
        }[]
      >`
        SELECT v.name AS "planName", v.version, e.rate_basis_points AS "rateBasisPoints",
          v.return_basis_points IS NOT NULL AS "rateSigned", count(*)::int AS investments,
          sum(e.capital_pesewas)::bigint AS capital, sum(e.amount_pesewas)::bigint AS earnings
        FROM earnings e
        JOIN investments i ON i.id = e.investment_id
        JOIN plan_versions v ON v.id = i.plan_version_id
        JOIN plans p ON p.id = v.plan_id
        WHERE e.run_id = ${id}::uuid
        GROUP BY p.position, v.id, e.rate_basis_points
        ORDER BY p.position, v.version`,
      this.prisma.earning.findMany({
        where: { runId: id },
        orderBy: { investment: { number: 'asc' } },
        take: MAX_LINES,
        include: {
          investment: { include: { planVersion: true, investor: { include: { profile: true } } } },
        },
      }),
    ]);
    return {
      ...item,
      decidedBy: run.decider && nameOf(run.decider),
      decidedAt: run.decidedAt?.toISOString() ?? null,
      note: run.note,
      canApprove: run.status === 'calculated' && run.calculatedBy !== staff.id,
      plans: plans.map(({ capital, earnings, ...plan }) => ({
        ...plan,
        capitalPesewas: Number(capital),
        earningsPesewas: Number(earnings),
      })),
      lines: lines.map(({ investment, ...line }) => ({
        investmentId: investment.id,
        number: investment.number,
        investorName: investment.investor.profile?.fullName ?? investment.investor.email,
        planName: investment.planVersion.name,
        capitalPesewas: Number(line.capitalPesewas),
        rateBasisPoints: line.rateBasisPoints,
        earningsPesewas: Number(line.amountPesewas),
      })),
      moreLines: item.investments - lines.length,
    };
  }

  /** Nobody sees the result until someone else approves it. */
  async calculate(
    staff: User,
    { cycleId, rates }: z.output<typeof calculateEarningsSchema>,
  ): Promise<{ id: string }> {
    return this.prisma.$transaction(
      async (db) => {
        const cycle = await this.cycles.lock(db, cycleId);
        if (cycle.status !== 'closed') {
          throw conflict('cycle_not_closed', 'Close the cycle first.');
        }
        const earlier = await db.earningRun.count({
          where: { cycleId, status: { not: 'rejected' } },
        });
        if (earlier > 0) {
          throw conflict(
            'already_calculated',
            'The earnings of this cycle are already calculated.',
          );
        }
        await this.assertNoCancellations(db, cycleId);
        const plans = await this.plansIn(db, cycleId);
        if (plans.length === 0) {
          throw conflict('no_investments', 'Nobody has an active investment in this cycle.');
        }
        const rateOf = ratesFor(plans, rates);

        const run = await db.earningRun.create({ data: { cycleId, calculatedBy: staff.id } });
        const investments = await db.investment.findMany({
          where: { cycleId, status: 'active' },
          orderBy: { id: 'asc' },
        });
        for (let start = 0; start < investments.length; start += CHUNK) {
          await db.earning.createMany({
            data: investments
              .slice(start, start + CHUNK)
              .map(({ id, planVersionId, amountPesewas }) => {
                const rateBasisPoints = rateOf(planVersionId);
                return {
                  runId: run.id,
                  investmentId: id,
                  capitalPesewas: amountPesewas,
                  rateBasisPoints,
                  amountPesewas: BigInt(earningsOn(Number(amountPesewas), rateBasisPoints)),
                };
              }),
          });
        }
        await this.log(db, 'earnings.calculated', run, cycle.name);
        return { id: run.id };
      },
      { timeout: TIMEOUT_MS },
    );
  }

  /** The second person. Pays every investment back with its earnings and settles the cycle. */
  async approve(
    staff: User,
    id: string,
    { note }: z.output<typeof confirmDepositSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(
      async (db) => {
        const run = await this.lock(db, id);
        if (run.calculatedBy === staff.id) {
          throw conflict(
            'second_person',
            'You calculated these earnings, so someone else has to approve them.',
          );
        }
        // The same order everywhere: first the people, always sorted, then the cycle.
        await db.$queryRaw`
          SELECT 1 FROM users WHERE id IN (
            SELECT i.investor_id FROM earnings e JOIN investments i ON i.id = e.investment_id
            WHERE e.run_id = ${id}::uuid
          ) ORDER BY id FOR UPDATE`;
        const cycle = await this.cycles.lock(db, run.cycleId);
        await this.assertNoCancellations(db, run.cycleId);

        const earnings = await db.earning.findMany({
          where: { runId: id },
          include: { investment: true },
        });
        const active = await db.investment.count({
          where: { cycleId: run.cycleId, status: 'active' },
        });
        if (
          active !== earnings.length ||
          earnings.some(({ investment }) => investment.status !== 'active')
        ) {
          throw conflict(
            'investments_changed',
            'An investment was cancelled since this was calculated. Reject it and calculate again.',
          );
        }

        await db.earningRun.update({
          where: { id },
          data: {
            status: 'approved',
            decidedBy: staff.id,
            decidedAt: new Date(),
            note: note || null,
          },
        });
        await db.investment.updateMany({
          where: { cycleId: run.cycleId, status: 'active' },
          data: { status: 'matured' },
        });
        await this.ledger.creditEarnings(
          db,
          earnings.map(({ investment, ...earning }) => ({
            ...earning,
            investorId: investment.investorId,
          })),
          staff.id,
        );
        await db.cycle.update({ where: { id: run.cycleId }, data: { status: 'settled' } });
        await this.log(db, 'earnings.approved', run, cycle.name, note ? { note } : {});
        await this.tellInvestors(db, id, cycle.name);
      },
      { timeout: TIMEOUT_MS },
    );
  }

  /** Also for the person who calculated it, to correct a rate. */
  async reject(staff: User, id: string, { reason }: z.output<typeof refuseSchema>): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const run = await this.lock(db, id);
      await db.earningRun.update({
        where: { id },
        data: { status: 'rejected', decidedBy: staff.id, decidedAt: new Date(), note: reason },
      });
      const cycle = await db.cycle.findUniqueOrThrow({ where: { id: run.cycleId } });
      await this.log(db, 'earnings.rejected', run, cycle.name, { reason });
    });
  }

  private async tellInvestors(
    db: Prisma.TransactionClient,
    runId: string,
    cycle: string,
  ): Promise<void> {
    const rows = await db.$queryRaw<
      { investorId: string; capital: bigint; earnings: bigint; balance: bigint }[]
    >`
      SELECT i.investor_id AS "investorId", sum(e.capital_pesewas)::bigint AS capital,
        sum(e.amount_pesewas)::bigint AS earnings, available_pesewas(i.investor_id) AS balance
      FROM earnings e JOIN investments i ON i.id = e.investment_id
      WHERE e.run_id = ${runId}::uuid GROUP BY i.investor_id`;
    await this.notifications.addEach(
      db,
      'earnings_paid',
      rows.map(({ investorId, capital, earnings, balance }) => ({
        userId: investorId,
        payload: {
          cycle,
          capitalPesewas: Number(capital),
          amountPesewas: Number(earnings),
          balancePesewas: Number(balance),
        },
      })),
    );
  }

  private async plansIn(db: Prisma.TransactionClient, cycleId: string): Promise<PlanToSettle[]> {
    const rows = await db.$queryRaw<(Omit<PlanToSettle, 'amountPesewas'> & { amount: bigint })[]>`
      SELECT v.id AS "planVersionId", v.name AS "planName", v.version,
        v.return_basis_points AS "returnBasisPoints", count(*)::int AS investments,
        sum(i.amount_pesewas)::bigint AS amount
      FROM investments i
      JOIN plan_versions v ON v.id = i.plan_version_id
      JOIN plans p ON p.id = v.plan_id
      WHERE i.cycle_id = ${cycleId}::uuid AND i.status = 'active'
      GROUP BY p.position, v.id ORDER BY p.position, v.version`;
    return rows.map(({ amount, ...row }) => ({ ...row, amountPesewas: Number(amount) }));
  }

  private cancelling(db: Prisma.TransactionClient, cycleId: string): Promise<number> {
    return db.investmentCancellation.count({
      where: { status: 'requested', investment: { cycleId } },
    });
  }

  private async assertNoCancellations(
    db: Prisma.TransactionClient,
    cycleId: string,
  ): Promise<void> {
    if ((await this.cancelling(db, cycleId)) > 0) {
      throw conflict(
        'cancellations_waiting',
        'A cancellation in this cycle still waits for an answer. Decide it first.',
      );
    }
  }

  private async lock(db: Prisma.TransactionClient, id: string): Promise<EarningRun> {
    await db.$queryRaw`SELECT 1 FROM earning_runs WHERE id = ${id}::uuid FOR UPDATE`;
    const run = await db.earningRun.findUnique({ where: { id } });
    if (!run) throw notFound('No such calculation');
    if (run.status !== 'calculated') {
      throw conflict('earnings_changed', 'Someone has already decided this. Reload the page.');
    }
    return run;
  }

  private async withTotals(runs: RunWithPeople[]): Promise<EarningRunItem[]> {
    const rows =
      runs.length === 0
        ? []
        : await this.prisma.$queryRaw<Totals[]>`
            SELECT e.run_id AS "runId", count(*)::int AS investments,
              count(DISTINCT i.investor_id)::int AS investors,
              sum(e.capital_pesewas)::bigint AS capital, sum(e.amount_pesewas)::bigint AS earnings
            FROM earnings e JOIN investments i ON i.id = e.investment_id
            WHERE e.run_id IN (${Prisma.join(runs.map(({ id }) => Prisma.sql`${id}::uuid`))})
            GROUP BY e.run_id`;
    const totals = new Map(rows.map((row) => [row.runId, row]));
    return runs.map((run) => {
      const total = totals.get(run.id);
      return {
        id: run.id,
        cycleName: run.cycle.name,
        status: run.status,
        investments: total?.investments ?? 0,
        investors: total?.investors ?? 0,
        capitalPesewas: Number(total?.capital ?? 0),
        earningsPesewas: Number(total?.earnings ?? 0),
        calculatedBy: nameOf(run.calculator),
        calculatedAt: run.calculatedAt.toISOString(),
      };
    });
  }

  private async log(
    db: Prisma.TransactionClient,
    action: string,
    { id, cycleId }: EarningRun,
    cycle: string,
    after: Prisma.InputJsonObject = {},
  ): Promise<void> {
    const { _sum, _count } = await db.earning.aggregate({
      where: { runId: id },
      _sum: { capitalPesewas: true, amountPesewas: true },
      _count: true,
    });
    await this.audit.record(db, {
      action,
      entity: 'cycle',
      entityId: cycleId,
      after: {
        cycle,
        investments: _count,
        capitalPesewas: Number(_sum.capitalPesewas ?? 0),
        earningsPesewas: Number(_sum.amountPesewas ?? 0),
        ...after,
      },
    });
  }
}

/** A rate that was signed is used as it is. The others have to be given, no more and no fewer. */
function ratesFor(
  plans: PlanToSettle[],
  given: z.output<typeof calculateEarningsSchema>['rates'],
): (planVersionId: string) => number {
  const rates = new Map(given.map((rate) => [rate.planVersionId, rate.returnBasisPoints]));
  const open = plans.filter(({ returnBasisPoints }) => returnBasisPoints === null);
  if (rates.size !== open.length || open.some(({ planVersionId }) => !rates.has(planVersionId))) {
    throw badRequest(
      'rates_missing',
      'Enter a percentage for every plan that was signed without one. Reload the page if it changed.',
    );
  }
  for (const { planVersionId, returnBasisPoints } of plans) {
    if (returnBasisPoints !== null) rates.set(planVersionId, returnBasisPoints);
  }
  return (planVersionId) => {
    const rate = rates.get(planVersionId);
    if (rate === undefined) throw new Error(`No rate for plan version ${planVersionId}`);
    return rate;
  };
}
