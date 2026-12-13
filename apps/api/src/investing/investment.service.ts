import {
  type InvestmentDetail,
  type InvestmentItem,
  type InvestmentPage,
  type InvestmentQuery,
  type decideCancellationSchema,
  investmentNumber,
  type refuseSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import { DocumentService } from '../documents/document.service.js';
import { CycleService } from '../funding/cycle.service.js';
import { investorsMatching, nameOf, toInvestor } from '../funding/investor-summary.js';
import { LedgerService } from '../funding/ledger.service.js';
import { PlanService } from '../funding/plan.service.js';
import type { Investment, Prisma, User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toInvestment, withPlan } from './investing.service.js';

const PAGE = 50;
const withInvestor = {
  ...withPlan,
  investor: { include: { profile: true } },
  cancellations: { where: { status: 'requested' } },
} satisfies Prisma.InvestmentInclude;

const toItem = (
  row: Prisma.InvestmentGetPayload<{ include: typeof withInvestor }>,
): InvestmentItem => ({
  ...toInvestment(row, true),
  investor: toInvestor(row.investor),
  cancelling: row.cancellations.some(({ status }) => status === 'requested'),
});

/** What staff see and do with investments that were made. */
@Injectable()
export class InvestmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly cycles: CycleService,
    private readonly plans: PlanService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** Newest first. */
  async list({ status, planId, cycleId, q, after }: InvestmentQuery): Promise<InvestmentPage> {
    const cancelling = { cancellations: { some: { status: 'requested' } } } as const;
    const where: Prisma.InvestmentWhereInput = {
      ...(status === 'cancelling' ? cancelling : { status }),
      ...(planId && { planVersion: { planId } }),
      ...(cycleId && { cycleId }),
      ...(q && { investor: investorsMatching(q) }),
    };
    const [rows, total, waiting, plans, cycles] = await Promise.all([
      this.prisma.investment.findMany({
        where: { ...where, ...(after && { id: { lt: after } }) },
        orderBy: { id: 'desc' },
        take: PAGE + 1,
        include: withInvestor,
      }),
      this.prisma.investment.aggregate({ where, _count: true, _sum: { amountPesewas: true } }),
      this.prisma.investment.count({ where: cancelling }),
      this.plans.list(),
      this.cycles.list(),
    ]);
    const page = rows.slice(0, PAGE);
    return {
      items: page.map(toItem),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      total: { count: total._count, amountPesewas: Number(total._sum.amountPesewas ?? 0) },
      cancelling: waiting,
      plans: plans.map(({ id, name }) => ({ id, name })),
      cycles: cycles.map(({ id, name }) => ({ id, name })),
    };
  }

  async open(staff: User, id: string): Promise<InvestmentDetail> {
    const row = await this.prisma.investment.findUnique({
      where: { id },
      include: {
        ...withInvestor,
        agreement: true,
        cancellations: { orderBy: { id: 'desc' }, include: { requester: true, decider: true } },
      },
    });
    if (!row) throw notFound('No such investment');
    const mayApprove = staff.role === 'finance' || staff.role === 'super_admin';
    return {
      ...toItem(row),
      planVersion: row.planVersion.version,
      signedName: row.signedName,
      agreement: {
        id: row.agreement.id,
        contentType: row.agreement.contentType,
        link: await this.documents.link(row.agreement, staff),
      },
      balancePesewas: await this.ledger.balance(this.prisma, row.investorId),
      cancellations: row.cancellations.map((item) => ({
        id: item.id,
        status: item.status,
        reason: item.reason,
        requestedBy: nameOf(item.requester),
        requestedAt: item.requestedAt.toISOString(),
        decidedBy: item.decider && nameOf(item.decider),
        decidedAt: item.decidedAt?.toISOString() ?? null,
        note: item.note,
        canApprove: item.status === 'requested' && mayApprove && item.requestedBy !== staff.id,
      })),
    };
  }

  async requestCancellation(
    staff: User,
    id: string,
    { reason }: z.output<typeof refuseSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const investment = await this.lock(db, id);
      const waiting = await db.investmentCancellation.count({
        where: { investmentId: id, status: 'requested' },
      });
      if (waiting > 0) {
        throw conflict('already_requested', 'Someone has already asked to cancel this investment.');
      }
      await db.investmentCancellation.create({
        data: { investmentId: id, reason, requestedBy: staff.id },
      });
      await this.log(db, 'investment.cancellation_requested', investment, { reason });
    });
  }

  /** Approval takes someone else. Declining does not, so a mistake can be taken back. */
  async decideCancellation(
    staff: User,
    id: string,
    { approve, note }: z.output<typeof decideCancellationSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const investment = await this.lock(db, id);
      const request = await db.investmentCancellation.findFirst({
        where: { investmentId: id, status: 'requested' },
      });
      if (!request) throw conflict('not_requested', 'This was already decided. Reload the page.');
      if (approve && request.requestedBy === staff.id) {
        throw conflict('second_person', 'You asked for this, so someone else has to approve it.');
      }
      await db.investmentCancellation.update({
        where: { id: request.id },
        data: {
          status: approve ? 'approved' : 'declined',
          decidedBy: staff.id,
          decidedAt: new Date(),
          note: note || null,
        },
      });
      const remark = note ? { note } : {};
      if (!approve) {
        await this.log(db, 'investment.cancellation_declined', investment, remark);
        return;
      }
      await db.investment.update({ where: { id }, data: { status: 'cancelled' } });
      await this.ledger.refundInvestment(db, investment, staff.id);
      const amountPesewas = Number(investment.amountPesewas);
      await this.log(db, 'investment.cancelled', investment, {
        amountPesewas,
        balancePesewas: await this.ledger.balance(db, investment.investorId),
        ...remark,
      });
      await this.notifications.add(db, investment.investorId, 'investment_cancelled', {
        investment: investmentNumber(investment.number),
        amountPesewas,
        reason: request.reason,
      });
    });
  }

  /** Waits for other changes to this investor's money, then insists that it is still active. */
  private async lock(db: Prisma.TransactionClient, id: string): Promise<Investment> {
    const found = await db.investment.findUnique({ where: { id } });
    if (!found) throw notFound('No such investment');
    await this.ledger.lock(db, found.investorId);
    const investment = await db.investment.findUniqueOrThrow({ where: { id } });
    if (investment.status !== 'active') {
      throw conflict('not_active', 'This investment is not active any more. Reload the page.');
    }
    return investment;
  }

  private log(
    db: Prisma.TransactionClient,
    action: string,
    { number, investorId }: Investment,
    after: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(db, {
      action,
      entity: 'user',
      entityId: investorId,
      after: { investment: investmentNumber(number), ...after },
    });
  }
}
