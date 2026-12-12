import {
  type CodeSent,
  type Cycle,
  type Investing,
  type Investment as InvestmentView,
  type InvestmentLimits,
  type OfferedPlan,
  type Plan,
  type PlanTerms,
  investmentNumber,
  limitProblem,
  orderSchema,
  sameName,
  type verifyCodeSchema,
} from '@almafarms/shared';
import { HttpStatus, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CodeService, codeExpired } from '../auth/code.service.js';
import { AppError, conflict, notFound } from '../common/errors.js';
import { requestContext } from '../common/request-context.js';
import { DocumentService } from '../documents/document.service.js';
import { CycleService } from '../funding/cycle.service.js';
import { LedgerService } from '../funding/ledger.service.js';
import { PlanService } from '../funding/plan.service.js';
import type { InvestorProfile, Prisma, User } from '../generated/prisma/client.js';
import { latestCheck } from '../kyc/investor-state.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { agreementPdf } from './agreement.js';

type Order = z.output<typeof orderSchema>;
const pendingOrderSchema = orderSchema.extend({ userId: z.uuid() });

export const withPlan = { planVersion: true, cycle: true } as const;

export const toInvestment = (
  row: Prisma.InvestmentGetPayload<{ include: typeof withPlan }>,
): InvestmentView => ({
  id: row.id,
  number: row.number,
  planId: row.planVersion.planId,
  planName: row.planVersion.name,
  cycleName: row.cycle.name,
  amountPesewas: Number(row.amountPesewas),
  status: row.status,
  signedAt: row.signedAt.toISOString(),
});

const toOffer = ({ id, version, name, amountPesewas }: Plan): OfferedPlan => ({
  id,
  version,
  name,
  amountPesewas,
});

/** From a balance to signed investments. */
@Injectable()
export class InvestingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly cycles: CycleService,
    private readonly plans: PlanService,
    private readonly codes: CodeService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async overview(user: User): Promise<Investing> {
    return this.prisma.$transaction(
      async (db) => {
        const profile = await this.approvedProfile(db, user.id);
        const cycle = await this.cycles.current(db);
        const rows = await db.investment.findMany({
          where: { investorId: user.id },
          orderBy: { id: 'desc' },
          include: withPlan,
        });
        return {
          fullName: profile?.fullName ?? null,
          cycle: cycle && {
            name: cycle.name,
            opensOn: cycle.opensOn,
            closesOn: cycle.closesOn,
            targetPesewas: cycle.targetPesewas,
            raisedPesewas: await this.cycles.raised(db, cycle.id),
          },
          plans: (await this.plans.list(db)).filter(({ active }) => active).map(toOffer),
          limits: profile && cycle && (await this.limits(db, profile, cycle)),
          investments: rows.map(toInvestment),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  /** The texts are long, so they are sent only when someone is about to read them. */
  async terms(planId: string): Promise<PlanTerms> {
    const plan = (await this.plans.list()).find(({ id, active }) => id === planId && active);
    if (!plan) throw notFound('This plan is not available');
    return { ...toOffer(plan), terms: plan.terms, riskNotice: plan.riskNotice };
  }

  /** Checks everything first, so nobody signs something that cannot go through. */
  async requestCode(user: User, order: Order): Promise<CodeSent> {
    await this.check(this.prisma, user, order);
    return this.codes.send({
      purpose: 'invest',
      phone: phoneOf(user),
      payload: { ...order, userId: user.id },
      deliver: true,
    });
  }

  /** The code is the signature. Takes the money and makes the investments, all or nothing. */
  async sign(user: User, input: z.output<typeof verifyCodeSchema>): Promise<Investing> {
    const challenge = await this.codes.verify(input.challengeId, 'invest', input.code);
    const order = pendingOrderSchema.safeParse(challenge.payload).data;
    if (order?.userId !== user.id) throw codeExpired();

    // The agreements are written first, because that is too slow to do while others wait.
    const { cycle, profile, lines, totalPesewas } = await this.check(this.prisma, user, order);
    const signedAt = new Date();
    const plans = lines.flatMap(({ plan, count }) => Array.from({ length: count }, () => plan));
    const numbers = await this.takeNumbers(plans.length);
    const signed = await Promise.all(
      plans.map(async (plan, index) => {
        const number = numbers[index] ?? 0;
        const pdf = await agreementPdf({
          number,
          fullName: profile.fullName ?? '',
          signedName: order.signedName,
          phone: phoneOf(user),
          depositReference: profile.depositReference ?? '',
          planName: plan.name,
          planVersion: plan.version,
          amountPesewas: plan.amountPesewas,
          cycleName: cycle.name,
          terms: plan.terms,
          riskNotice: plan.riskNotice,
          signedAt,
        });
        return { plan, number, pdf };
      }),
    );

    await this.documents.withFiles(
      signed.map(({ pdf }) => pdf),
      'application/pdf',
      (files) =>
        this.prisma.$transaction(async (db) => {
          await this.ledger.lock(db, user.id);
          await this.cycles.lock(db, cycle.id);
          // Something may have changed since the first check, also by the same person elsewhere.
          const now = await this.check(db, user, order);
          if (now.cycle.id !== cycle.id) {
            throw conflict('cycle_changed', 'The cycle has changed. Start again.');
          }
          await this.codes.consume(db, challenge.id);

          const documents = await db.document.createManyAndReturn({
            data: files.map((file) => ({
              ...file,
              ownerId: user.id,
              kind: 'investment_agreement' as const,
            })),
          });
          const documentIds = new Map(documents.map(({ id, storageKey }) => [storageKey, id]));
          const investments = await db.investment.createManyAndReturn({
            data: signed.map(({ plan, number }, index) => ({
              number,
              investorId: user.id,
              cycleId: cycle.id,
              planVersionId: plan.versionId,
              amountPesewas: BigInt(plan.amountPesewas),
              agreementDocumentId: documentIds.get(files[index]?.storageKey ?? '') ?? '',
              signedName: order.signedName,
              signedPhone: phoneOf(user),
              signedIp: requestContext()?.ip ?? null,
              signedAt,
            })),
          });
          await this.ledger.payInvestments(db, investments);

          const balancePesewas = await this.ledger.balance(db, user.id);
          await this.audit.record(db, {
            action: 'investment.made',
            entity: 'user',
            entityId: user.id,
            after: {
              investments: numbers.map(investmentNumber).join(', '),
              plans: lines.map(({ plan, count }) => `${count} x ${plan.name}`).join(', '),
              cycle: cycle.name,
              amountPesewas: totalPesewas,
              balancePesewas,
            },
          });
          await this.notifications.add(db, user.id, 'investment_made', {
            count: investments.length,
            amountPesewas: totalPesewas,
            balancePesewas,
          });
        }),
    );
    return this.overview(user);
  }

  /** A link that opens outside the app, such as in the phone's browser. */
  async agreementLink(user: User, id: string): Promise<{ link: string }> {
    const investment = await this.prisma.investment.findFirst({
      where: { id, investorId: user.id },
      include: { agreement: true },
    });
    if (!investment) throw notFound('No such investment');
    return { link: await this.documents.ownLink(investment.agreement) };
  }

  /** Every rule for investing. Refuses with a message the investor can act on. */
  private async check(db: Prisma.TransactionClient, user: User, order: Order) {
    const profile = await this.approvedProfile(db, user.id);
    if (!profile) throw conflict('not_verified', 'Verify your identity before you invest');
    if (!sameName(order.signedName, profile.fullName ?? '')) {
      const message = `Type your name as we know it: ${profile.fullName ?? ''}`;
      throw new AppError(HttpStatus.BAD_REQUEST, 'wrong_name', message, { signedName: message });
    }
    const cycle = await this.cycles.current(db);
    if (!cycle) throw conflict('no_open_cycle', 'No cycle is open right now');

    const plans = await this.plans.list(db);
    const lines = order.items.map(({ planId, version, count }) => {
      const plan = plans.find(({ id }) => id === planId);
      if (!plan?.active) throw conflict('plan_unavailable', 'This plan is not available any more');
      if (plan.version !== version) {
        throw conflict(
          'plan_changed',
          `The ${plan.name} plan has just changed. Read it again before you sign.`,
        );
      }
      return { plan, count };
    });
    const totalPesewas = lines.reduce(
      (sum, { plan, count }) => sum + plan.amountPesewas * count,
      0,
    );
    const problem = limitProblem(await this.limits(db, profile, cycle), totalPesewas);
    if (problem) throw conflict(problem.code, problem.message);
    return { profile, cycle, lines, totalPesewas };
  }

  private async limits(
    db: Prisma.TransactionClient,
    profile: InvestorProfile,
    cycle: Cycle,
  ): Promise<InvestmentLimits> {
    const investorId = profile.userId;
    const sum = async (where: Prisma.InvestmentWhereInput) => {
      const { _sum } = await db.investment.aggregate({
        where: { investorId, status: 'active', ...where },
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

  private async approvedProfile(
    db: Prisma.TransactionClient,
    userId: string,
  ): Promise<InvestorProfile | null> {
    const check = await latestCheck(db, userId);
    return check?.status === 'approved'
      ? db.investorProfile.findUnique({ where: { userId } })
      : null;
  }

  private async takeNumbers(count: number): Promise<number[]> {
    const rows = await this.prisma.$queryRaw<{ number: bigint }[]>`
      SELECT nextval(pg_get_serial_sequence('investments', 'number')) AS number
      FROM generate_series(1, ${count}::int)`;
    return rows.map(({ number }) => Number(number));
  }
}

function phoneOf({ id, phone }: User): string {
  if (!phone) throw new Error(`Investor ${id} has no phone number`);
  return phone;
}
