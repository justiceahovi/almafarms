import type { Plan as PlanView, planVersionSchema } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SHOW_RETURNS = 'show_returns';
const withLatest = {
  versions: { orderBy: { version: 'desc' }, take: 1, include: { creator: true } },
} as const;
type PlanWithLatest = Prisma.PlanGetPayload<{ include: typeof withLatest }>;

function toView({ id, active, versions: [latest] }: PlanWithLatest): PlanView {
  if (!latest) throw new Error(`Plan ${id} has no version`);
  return {
    id,
    active,
    version: latest.version,
    versionId: latest.id,
    name: latest.name,
    amountPesewas: Number(latest.amountPesewas),
    terms: latest.terms,
    riskNotice: latest.riskNotice,
    returnBasisPoints: latest.returnBasisPoints,
    updatedAt: latest.createdAt.toISOString(),
    updatedBy: latest.creator?.name ?? null,
  };
}

@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(db: Prisma.TransactionClient = this.prisma): Promise<PlanView[]> {
    const plans = await db.plan.findMany({
      orderBy: { position: 'asc' },
      include: withLatest,
    });
    return plans.map(toView);
  }

  /** Every edit is a new version. Investments already made keep the one they were signed under. */
  async edit(
    staff: User,
    id: string,
    { basedOn, ...input }: z.output<typeof planVersionSchema>,
  ): Promise<PlanView> {
    return this.prisma.$transaction(async (db) => {
      const before = await this.lock(db, id);
      if (before.version !== basedOn) {
        throw conflict('plan_changed', 'Someone else changed this plan. Reload the page.');
      }
      const keys = Object.keys(input) as (keyof typeof input)[];
      const changed = keys.filter((key) => before[key] !== input[key]);
      if (changed.length === 0) return before;
      const version = before.version + 1;
      await db.planVersion.create({
        data: {
          ...input,
          planId: id,
          version,
          amountPesewas: BigInt(input.amountPesewas),
          createdBy: staff.id,
        },
      });
      // The texts are long, and every version of them is kept anyway.
      const short = (plan: typeof input) => ({
        name: plan.name,
        amountPesewas: plan.amountPesewas,
        returnBasisPoints: plan.returnBasisPoints,
      });
      await this.audit.record(db, {
        action: 'plan.updated',
        entity: 'plan',
        entityId: id,
        before: { ...short(before), version: before.version },
        after: { ...short(input), version, changed },
      });
      return toView(await db.plan.findUniqueOrThrow({ where: { id }, include: withLatest }));
    });
  }

  async setActive(id: string, active: boolean): Promise<PlanView> {
    return this.prisma.$transaction(async (db) => {
      const before = await this.lock(db, id);
      if (before.active === active) return before;
      await db.plan.update({ where: { id }, data: { active } });
      await this.audit.record(db, {
        action: active ? 'plan.activated' : 'plan.deactivated',
        entity: 'plan',
        entityId: id,
        before: { active: before.active },
        after: { active },
      });
      return { ...before, active };
    });
  }

  /**
   * Whether investors see the return of a plan, also in their agreement. Off until a super admin
   * says that the board and the legal adviser have approved it.
   */
  async returnsVisible(db: Prisma.TransactionClient = this.prisma): Promise<boolean> {
    const setting = await db.setting.findUnique({ where: { key: SHOW_RETURNS } });
    return setting?.value === true;
  }

  async setReturnsVisible(visible: boolean): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const before = await this.returnsVisible(db);
      if (before === visible) return;
      await db.setting.upsert({
        where: { key: SHOW_RETURNS },
        create: { key: SHOW_RETURNS, value: visible },
        update: { value: visible },
      });
      await this.audit.record(db, {
        action: visible ? 'settings.returns_shown' : 'settings.returns_hidden',
        entity: 'setting',
        entityId: 'Returns in the app',
        before: { visible: before },
        after: { visible },
      });
    });
  }

  private async lock(db: Prisma.TransactionClient, id: string): Promise<PlanView> {
    await db.$queryRaw`SELECT 1 FROM plans WHERE id = ${id}::uuid FOR UPDATE`;
    const plan = await db.plan.findUnique({ where: { id }, include: withLatest });
    if (!plan) throw notFound('No such plan');
    return toView(plan);
  }
}
