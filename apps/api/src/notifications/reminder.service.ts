import { type Cycle, personalRoom, today } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { CycleService } from '../funding/cycle.service.js';
import { PlanService } from '../funding/plan.service.js';
import { LimitService } from '../investing/limit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationService } from './notification.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 200;
/** How long a balance may wait before we mention it. */
const BALANCE_WAITS_DAYS = 3;
/** Days before the last day to invest. */
const CLOSING_SOON = [1, 7];

/** Reminds people who can still invest. Runs in the worker, once a day. */
@Injectable()
export class ReminderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cycles: CycleService,
    private readonly plans: PlanService,
    private readonly limits: LimitService,
    private readonly notifications: NotificationService,
  ) {}

  /** Running it again sends nothing twice. */
  async run(): Promise<void> {
    const cycle = await this.cycles.current();
    const plans = (await this.plans.list()).filter(({ active }) => active);
    if (!cycle || plans.length === 0) return;
    const smallest = Math.min(...plans.map(({ amountPesewas }) => amountPesewas));

    let after: string | undefined;
    do {
      const people = await this.prisma.user.findMany({
        where: {
          role: 'investor',
          status: 'active',
          kycChecks: { some: { status: 'approved' } },
          ...(after && { id: { gt: after } }),
        },
        orderBy: { id: 'asc' },
        take: PAGE,
        select: { id: true },
      });
      for (const { id } of people) await this.remind(id, cycle, smallest);
      after = people.length === PAGE ? people.at(-1)?.id : undefined;
    } while (after);
  }

  private async remind(investorId: string, cycle: Cycle, smallest: number): Promise<void> {
    const profile = await this.limits.approvedProfile(this.prisma, investorId);
    if (!profile) return;
    const limits = await this.limits.of(this.prisma, profile, cycle);
    // Nobody is told to do something the rules do not allow them.
    if (Math.min(personalRoom(limits), limits.cycleLeftPesewas) < smallest) return;

    const { balancePesewas } = limits;
    const payload = { cycle: cycle.name, closesOn: cycle.closesOn, balancePesewas };
    const daysLeft = (Date.parse(cycle.closesOn) - Date.parse(today())) / DAY_MS;
    const closing = CLOSING_SOON.find((days) => daysLeft <= days);
    if (closing !== undefined) {
      await this.notifications.add(this.prisma, investorId, 'cycle_closing', payload, {
        onceKey: `closing:${cycle.id}:${closing}`,
      });
      return;
    }
    if (balancePesewas < smallest) return;
    const last = await this.prisma.ledgerEntry.findFirst({
      where: { investorId },
      orderBy: { id: 'desc' },
    });
    if (!last || last.at.getTime() > Date.now() - BALANCE_WAITS_DAYS * DAY_MS) return;
    // Once for each change of the balance.
    await this.notifications.add(this.prisma, investorId, 'balance_waiting', payload, {
      onceKey: `balance:${last.id}`,
    });
  }
}
