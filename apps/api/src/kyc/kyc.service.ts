import {
  DOCUMENT_KINDS,
  type DocumentKind,
  type InvestorProfile as ProfileView,
  type KycOverview,
  type contactDetailsSchema,
  type incomeDetailsSchema,
  type personalDetailsSchema,
  requiredDocuments,
  type submitKycSchema,
} from '@almafarms/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict } from '../common/errors.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { CryptoService } from '../crypto/crypto.service.js';
import type { Document, InvestorProfile, Prisma, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { KYC_QUEUE, KYC_SEND_JOB } from '../queue/queue.constants.js';
import { latestCheck, lockInvestor } from './investor-state.js';
import { KycProvider } from './kyc-provider.js';

type KycDocument = Document & { kind: DocumentKind };

export const toProfile = (profile: InvestorProfile | null): ProfileView => ({
  fullName: profile?.fullName ?? null,
  dateOfBirth: profile?.dateOfBirth?.toISOString().slice(0, 10) ?? null,
  address: profile?.address ?? null,
  occupation: profile?.occupation ?? null,
  nextOfKinName: profile?.nextOfKinName ?? null,
  nextOfKinRelationship: profile?.nextOfKinRelationship ?? null,
  nextOfKinPhone: profile?.nextOfKinPhone ?? null,
  annualIncomePesewas: toNumber(profile?.annualIncomePesewas),
  otherCrowdfundingPesewas: toNumber(profile?.otherCrowdfundingPesewas),
  sourceOfFunds: profile?.sourceOfFunds ?? null,
  investorType: profile?.investorType ?? null,
});

const toNumber = (value: bigint | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/** Binds an encrypted card number to its owner. */
export const cardContext = (userId: string): string => `ghana-card:${userId}`;

/** What the investor does: fill in their details and send them for checking. */
@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly provider: KycProvider,
    private readonly audit: AuditService,
    private readonly limits: RateLimitService,
    @InjectQueue(KYC_QUEUE) private readonly queue: Queue,
  ) {}

  async overview(user: User): Promise<KycOverview> {
    const [profile, check, documents] = await Promise.all([
      this.prisma.investorProfile.findUnique({ where: { userId: user.id } }),
      latestCheck(this.prisma, user.id),
      this.newestDocuments(this.prisma, user.id),
    ]);
    return {
      status: check?.status ?? 'not_started',
      reason: check?.reason ?? null,
      submittedAt: check?.createdAt.toISOString() ?? null,
      profile: toProfile(profile),
      documents: documents.map(({ kind, createdAt }) => ({
        kind,
        uploadedAt: createdAt.toISOString(),
      })),
      ghanaCardMasked: check
        ? this.crypto
            .decrypt(check.ghanaCardNo, cardContext(user.id))
            .replace(/\d{7}(?=\d\d-)/, '*******')
        : null,
      depositReference: check?.status === 'approved' ? (profile?.depositReference ?? null) : null,
    };
  }

  async saveDetails(
    user: User,
    { dateOfBirth, ...rest }: z.output<typeof personalDetailsSchema>,
  ): Promise<KycOverview> {
    await this.save(user, 'full', { ...rest, dateOfBirth: new Date(dateOfBirth) }, rest.fullName);
    return this.overview(user);
  }

  async saveContact(
    user: User,
    input: z.output<typeof contactDetailsSchema>,
  ): Promise<KycOverview> {
    await this.save(user, 'contact', input);
    return this.overview(user);
  }

  async saveIncome(user: User, input: z.output<typeof incomeDetailsSchema>): Promise<KycOverview> {
    await this.save(user, 'full', {
      ...input,
      annualIncomePesewas: BigInt(input.annualIncomePesewas),
      otherCrowdfundingPesewas: BigInt(input.otherCrowdfundingPesewas),
    });
    return this.overview(user);
  }

  async submit(user: User, input: z.output<typeof submitKycSchema>): Promise<KycOverview> {
    this.provider.assertAvailable();
    // Each check costs money.
    await this.limits.hit(`kyc-submit:${user.id}`, 5, 24 * 60 * 60);
    const check = await this.prisma.$transaction(async (db) => {
      await lockInvestor(db, user.id, 'full');
      const profile = await db.investorProfile.findUnique({ where: { userId: user.id } });
      const documents = await this.newestDocuments(db, user.id);
      const needed = requiredDocuments(profile?.investorType ?? null);
      const sent = documents.filter(({ kind }) => needed.includes(kind));
      if (Object.values(toProfile(profile)).includes(null) || sent.length < needed.length) {
        throw conflict('kyc_incomplete', 'Finish every step before you send your details');
      }

      const created = await db.kycCheck.create({
        data: {
          userId: user.id,
          provider: this.provider.name,
          ghanaCardNo: this.crypto.encrypt(input.ghanaCardNumber, cardContext(user.id)),
          ghanaCardHash: this.crypto.lookupHash(input.ghanaCardNumber),
          consentedAt: new Date(),
          documents: { connect: sent.map(({ id }) => ({ id })) },
        },
      });
      await this.audit.record(db, {
        action: 'kyc.submitted',
        entity: 'user',
        entityId: user.id,
        after: { checkId: created.id, investorType: profile?.investorType ?? null },
      });
      return created;
    });
    // If this fails, the worker's regular sweep finds the check and sends it.
    await this.queue
      .add(KYC_SEND_JOB, { checkId: check.id }, { jobId: check.id })
      .catch((error: unknown) => {
        this.logger.warn(`Could not queue identity check ${check.id}: ${String(error)}`);
      });
    return this.overview(user);
  }

  private async save(
    user: User,
    change: 'full' | 'contact',
    data: Omit<Prisma.InvestorProfileUncheckedCreateInput, 'userId'>,
    name?: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      await lockInvestor(db, user.id, change);
      const before = toProfile(await db.investorProfile.findUnique({ where: { userId: user.id } }));
      const after = toProfile(
        await db.investorProfile.upsert({
          where: { userId: user.id },
          create: { userId: user.id, ...data },
          update: data,
        }),
      );
      if (name) await db.user.update({ where: { id: user.id }, data: { name } });
      const keys = Object.keys(after) as (keyof ProfileView)[];
      // Names the personal fields that changed, without copying them into a log kept for ever.
      // The two that set how much someone may invest are kept in full.
      const limits = ({ annualIncomePesewas, investorType }: ProfileView) => ({
        annualIncomePesewas,
        investorType,
      });
      await this.audit.record(db, {
        action: 'profile.updated',
        entity: 'user',
        entityId: user.id,
        before: limits(before),
        after: { ...limits(after), changed: keys.filter((key) => before[key] !== after[key]) },
      });
    });
  }

  private async newestDocuments(
    db: Prisma.TransactionClient,
    ownerId: string,
  ): Promise<KycDocument[]> {
    const documents = await db.document.findMany({
      where: { ownerId, kind: { in: [...DOCUMENT_KINDS] } },
      orderBy: [{ kind: 'asc' }, { id: 'desc' }],
      distinct: ['kind'],
    });
    return documents as KycDocument[];
  }
}
