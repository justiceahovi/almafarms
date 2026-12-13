import type { Cycle as CycleView, cycleSchema, cycleStatusSchema } from '@almafarms/shared';
import { acceptsInvestments, formatGhs, today } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import { isDuplicate } from '../common/prisma-errors.js';
import type { Cycle, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const toDay = (date: Date): string => date.toISOString().slice(0, 10);

const toView = (cycle: Cycle): CycleView => ({
  id: cycle.id,
  name: cycle.name,
  opensOn: toDay(cycle.opensOn),
  closesOn: toDay(cycle.closesOn),
  endsOn: cycle.endsOn && toDay(cycle.endsOn),
  targetPesewas: Number(cycle.targetPesewas),
  status: cycle.status,
});

const toLog = ({ name, opensOn, closesOn, endsOn, targetPesewas }: CycleView) => ({
  name,
  opensOn,
  closesOn,
  endsOn,
  targetPesewas,
});

@Injectable()
export class CycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(db: Prisma.TransactionClient = this.prisma): Promise<CycleView[]> {
    const cycles = await db.cycle.findMany({
      orderBy: [{ opensOn: 'desc' }, { id: 'desc' }],
    });
    return cycles.map(toView);
  }

  /** The cycle people can invest in today, if there is one. */
  async current(db: Prisma.TransactionClient = this.prisma): Promise<CycleView | null> {
    const cycle = await db.cycle.findFirst({ where: { status: 'open' } });
    const view = cycle && toView(cycle);
    return view && acceptsInvestments(view) ? view : null;
  }

  /** What people have invested in it so far. */
  async raised(db: Prisma.TransactionClient, id: string): Promise<number> {
    const { _sum } = await db.investment.aggregate({
      where: { cycleId: id, status: { not: 'cancelled' } },
      _sum: { amountPesewas: true },
    });
    return Number(_sum.amountPesewas ?? 0);
  }

  create(input: z.output<typeof cycleSchema>): Promise<CycleView> {
    return this.save(async (db) => {
      const created = toView(await db.cycle.create({ data: toData(input) }));
      await this.audit.record(db, {
        action: 'cycle.created',
        entity: 'cycle',
        entityId: created.id,
        after: toLog(created),
      });
      return created;
    });
  }

  update(id: string, input: z.output<typeof cycleSchema>): Promise<CycleView> {
    return this.save(async (db) => {
      const before = await this.lock(db, id);
      if (before.status === 'settled') {
        throw conflict('cycle_settled', 'This cycle is settled and cannot change any more.');
      }
      const raised = await this.raised(db, id);
      if (input.targetPesewas < raised) {
        throw conflict(
          'target_too_low',
          `People have already invested ${formatGhs(raised)}. The target cannot be lower.`,
        );
      }
      const after = toView(await db.cycle.update({ where: { id }, data: toData(input) }));
      await this.audit.record(db, {
        action: 'cycle.updated',
        entity: 'cycle',
        entityId: id,
        before: toLog(before),
        after: toLog(after),
      });
      return after;
    });
  }

  /** A closed cycle can be opened again, for example after its closing date was moved. */
  async setStatus(id: string, { status }: z.output<typeof cycleStatusSchema>): Promise<CycleView> {
    return this.prisma.$transaction(async (db) => {
      // Two people opening different cycles at once wait for each other here.
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cycle-status'))`;
      const before = await this.lock(db, id);
      if (before.status === status) return before;
      const allowed = status === 'open' ? ['draft', 'closed'] : ['open'];
      if (!allowed.includes(before.status)) {
        throw conflict('cycle_status', 'This cycle has changed. Reload the page.');
      }
      if (status === 'open') {
        const ended = await db.earningRun.count({
          where: { cycleId: id, status: { not: 'rejected' } },
        });
        if (ended > 0) {
          throw conflict(
            'cycle_ending',
            'The earnings of this cycle are already calculated, so it cannot open again.',
          );
        }
        const open = await db.cycle.findFirst({ where: { status: 'open' } });
        if (open)
          throw conflict('cycle_open', `Close "${open.name}" first. One cycle can be open.`);
        if (before.closesOn < today()) {
          throw conflict('cycle_over', 'The closing date has passed. Change it first.');
        }
      }
      const after = toView(await db.cycle.update({ where: { id }, data: { status } }));
      await this.audit.record(db, {
        action: status === 'open' ? 'cycle.opened' : 'cycle.closed',
        entity: 'cycle',
        entityId: id,
        before: { status: before.status },
        after: { status },
      });
      return after;
    });
  }

  /** Makes changes to a cycle, and investments in it, wait for each other. */
  async lock(db: Prisma.TransactionClient, id: string): Promise<CycleView> {
    await db.$queryRaw`SELECT 1 FROM cycles WHERE id = ${id}::uuid FOR UPDATE`;
    const cycle = await db.cycle.findUnique({ where: { id } });
    if (!cycle) throw notFound('No such cycle');
    return toView(cycle);
  }

  private async save<T>(work: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      if (isDuplicate(error)) throw conflict('cycle_name', 'Another cycle already has this name');
      throw error;
    }
  }
}

const toData = (input: z.output<typeof cycleSchema>) => ({
  name: input.name,
  opensOn: new Date(input.opensOn),
  closesOn: new Date(input.closesOn),
  endsOn: input.endsOn === null ? null : new Date(input.endsOn),
  targetPesewas: BigInt(input.targetPesewas),
});
