import type {
  DocumentKind,
  KycCase,
  KycQueueItem,
  KycQueuePage,
  kycQueueQuerySchema,
  reviewKycSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { DocumentService } from '../documents/document.service.js';
import { type KycCheck, Prisma, type User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { latestCheck, lockInvestor } from './investor-state.js';
import type { KycCallback } from './kyc-provider.js';
import { cardContext, toProfile } from './kyc.service.js';

const PAGE = 50;
const withPerson = { user: { include: { profile: true } } } as const;
type CheckWithPerson = Prisma.KycCheckGetPayload<{ include: typeof withPerson }>;

const toItem = (check: CheckWithPerson): KycQueueItem => ({
  id: check.id,
  fullName: check.user.profile?.fullName ?? check.user.email,
  phone: check.user.phone,
  investorType: check.user.profile?.investorType ?? 'retail',
  result: check.result,
  status: check.status,
  submittedAt: check.createdAt.toISOString(),
});

/** What happens to a submission: the provider's result, then a decision by staff. */
@Injectable()
export class KycReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** A repeated or late result changes nothing. */
  async recordResult({ reference, jobId, passed, checks }: KycCallback): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const result = passed ? 'passed' : 'failed';
      const { count } = await db.kycCheck.updateMany({
        where: { id: reference, result: 'waiting' },
        data: { result, resultChecks: checks, resultAt: new Date(), providerJobId: jobId },
      });
      if (count === 0) return;
      const { userId } = await db.kycCheck.findUniqueOrThrow({ where: { id: reference } });
      await this.audit.record(db, {
        action: 'kyc.result_received',
        entity: 'user',
        entityId: userId,
        after: { checkId: reference, result, ...checks },
      });
    });
  }

  /** Waiting cases oldest first, decided ones newest first. */
  async list({ status, after }: z.output<typeof kycQueueQuerySchema>): Promise<KycQueuePage> {
    const oldestFirst = status === 'pending';
    const rows = await this.prisma.kycCheck.findMany({
      where: { status, ...(after && { id: oldestFirst ? { gt: after } : { lt: after } }) },
      orderBy: { id: oldestFirst ? 'asc' : 'desc' },
      take: PAGE + 1,
      include: withPerson,
    });
    const page = rows.slice(0, PAGE);
    return {
      items: page.map(toItem),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async open(staff: User, id: string): Promise<KycCase> {
    const check = await this.prisma.kycCheck.findUnique({
      where: { id },
      include: { ...withPerson, reviewer: true, documents: { orderBy: { kind: 'asc' } } },
    });
    if (!check) throw notFound('No such identity check');
    const [latest, sameCard] = await Promise.all([
      latestCheck(this.prisma, check.userId),
      this.prisma.investorProfile.findUnique({ where: { ghanaCardHash: check.ghanaCardHash } }),
    ]);
    await this.audit.record(this.prisma, {
      action: 'kyc.case_viewed',
      entity: 'user',
      entityId: check.userId,
      after: { checkId: id },
    });
    return {
      ...toItem(check),
      email: check.user.email,
      profile: toProfile(check.user.profile),
      ghanaCardNumber: this.crypto.decrypt(check.ghanaCardNo, cardContext(check.userId)),
      provider: check.provider,
      checks: check.resultChecks as Record<string, boolean>,
      documents: await Promise.all(
        check.documents.map(async (document) => ({
          id: document.id,
          kind: document.kind as DocumentKind,
          contentType: document.contentType,
          link: await this.documents.link(document, staff),
        })),
      ),
      duplicateCard: sameCard !== null && sameCard.userId !== check.userId,
      depositReference: check.user.profile?.depositReference ?? null,
      reason: check.reason,
      reviewedBy: check.reviewer?.name ?? null,
      reviewedAt: check.reviewedAt?.toISOString() ?? null,
      latest: latest?.id === id,
    };
  }

  async review(staff: User, id: string, input: z.output<typeof reviewKycSchema>): Promise<void> {
    const found = await this.prisma.kycCheck.findUnique({ where: { id } });
    if (!found) throw notFound('No such identity check');
    await this.prisma.$transaction(async (db) => {
      const check = await lockInvestor(db, found.userId, 'review');
      // An approved person can be asked for more, which stops new investments until it is settled.
      const open =
        check?.status === 'pending' ||
        (check?.status === 'approved' && input.decision === 'request_info');
      if (check?.id !== id || !open) {
        throw conflict('kyc_decided', 'Someone has already decided this case. Reload the page.');
      }
      if (input.decision === 'approve') await this.approve(db, staff, check);
      else await this.sendBack(db, staff, check, input.decision, input.reason);
    });
  }

  private async approve(db: Prisma.TransactionClient, staff: User, check: KycCheck): Promise<void> {
    if (check.result !== 'passed') {
      throw conflict(
        'kyc_not_passed',
        'The identity provider has not confirmed this person, so they cannot be approved.',
      );
    }
    await this.decide(db, staff, check, 'approved', null);
    const profile = await db.investorProfile.findUniqueOrThrow({ where: { userId: check.userId } });
    const depositReference = profile.depositReference ?? (await this.nextReference(db));
    try {
      await db.investorProfile.update({
        where: { userId: check.userId },
        data: { depositReference, ghanaCardHash: check.ghanaCardHash },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('duplicate_card', 'Another approved investor already uses this Ghana Card.');
      }
      throw error;
    }
    await this.notifications.add(db, check.userId, 'kyc_approved', { depositReference });
  }

  private async sendBack(
    db: Prisma.TransactionClient,
    staff: User,
    check: KycCheck,
    decision: 'reject' | 'request_info',
    reason: string,
  ): Promise<void> {
    const rejected = decision === 'reject';
    await this.decide(db, staff, check, rejected ? 'rejected' : 'more_info', reason);
    await this.notifications.add(db, check.userId, rejected ? 'kyc_rejected' : 'kyc_more_info', {
      reason,
    });
  }

  private async decide(
    db: Prisma.TransactionClient,
    staff: User,
    check: KycCheck,
    status: 'approved' | 'rejected' | 'more_info',
    reason: string | null,
  ): Promise<void> {
    await db.kycCheck.update({
      where: { id: check.id },
      data: { status, reason, reviewedBy: staff.id, reviewedAt: new Date() },
    });
    await this.audit.record(db, {
      action: `kyc.${status}`,
      entity: 'user',
      entityId: check.userId,
      before: { status: check.status },
      after: { status, checkId: check.id, ...(reason && { reason }) },
    });
  }

  private async nextReference(db: Prisma.TransactionClient): Promise<string> {
    const [row] = await db.$queryRaw<{ n: bigint }[]>`SELECT nextval('deposit_reference_seq') AS n`;
    if (!row) throw new Error('No deposit reference');
    return `ALM-${String(row.n).padStart(6, '0')}`;
  }
}
