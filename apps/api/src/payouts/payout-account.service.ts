import {
  type AccountToCheck,
  type CodeSent,
  type PayoutAccount as PayoutAccountView,
  type PayoutAccountInput,
  type refuseSchema,
  type verifyCodeSchema,
  maskedAccount,
  payoutAccountSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CodeService, codeExpired } from '../auth/code.service.js';
import { conflict, notFound } from '../common/errors.js';
import { toInvestor } from '../funding/investor-summary.js';
import { LedgerService } from '../funding/ledger.service.js';
import type { PayoutAccount, Prisma, User } from '../generated/prisma/client.js';
import { latestCheck } from '../kyc/investor-state.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const requestSchema = z.object({ userId: z.uuid(), account: payoutAccountSchema });

export const toAccount = (row: PayoutAccount): PayoutAccountView => ({
  id: row.id,
  type: row.type,
  provider: row.provider,
  accountName: row.accountName,
  number: row.number,
  status: row.status,
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
});

/** Where investors are paid. Staff check every new account before money goes there. */
@Injectable()
export class PayoutAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly codes: CodeService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** The one in use, and a newer one that is being checked or was refused. */
  async of(db: Prisma.TransactionClient, userId: string) {
    const account = await db.payoutAccount.findFirst({ where: { userId, status: 'verified' } });
    const newest = await db.payoutAccount.findFirst({
      where: { userId },
      orderBy: { id: 'desc' },
    });
    return {
      account: account && toAccount(account),
      next: newest && newest.id !== account?.id ? toAccount(newest) : null,
    };
  }

  /** A code goes to the phone, so a stolen unlocked session cannot redirect someone's money. */
  async requestCode(user: User, account: PayoutAccountInput): Promise<CodeSent> {
    await this.check(this.prisma, user.id, account);
    return this.codes.send({
      purpose: 'payout_account',
      phone: user.phone ?? '',
      payload: { userId: user.id, account },
      deliver: true,
    });
  }

  async add(user: User, input: z.output<typeof verifyCodeSchema>): Promise<void> {
    const challenge = await this.codes.verify(input.challengeId, 'payout_account', input.code);
    const request = requestSchema.safeParse(challenge.payload).data;
    if (request?.userId !== user.id) throw codeExpired();
    const { account } = request;
    await this.prisma.$transaction(async (db) => {
      await this.ledger.lock(db, user.id);
      await this.check(db, user.id, account);
      await this.codes.consume(db, challenge.id);
      await db.payoutAccount.create({ data: { ...account, userId: user.id } });
      await this.log(db, 'payout.account_added', user.id, account);
      await this.notifications.add(db, user.id, 'payout_account_added', {
        account: maskedAccount(account),
      });
    });
  }

  /** Oldest first. */
  async waiting(): Promise<AccountToCheck[]> {
    const rows = await this.prisma.payoutAccount.findMany({
      where: { status: 'pending' },
      orderBy: { id: 'asc' },
      take: 100,
      include: {
        user: {
          include: { profile: true, payoutAccounts: { where: { status: 'verified' }, take: 1 } },
        },
      },
    });
    return rows.map(({ user, ...row }) => {
      const [current] = user.payoutAccounts;
      return {
        ...toAccount(row),
        investor: toInvestor(user),
        current: current ? toAccount(current) : null,
      };
    });
  }

  /** It takes the place of the one in use. */
  async verify(staff: User, id: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const account = await this.lock(db, id);
      const { userId } = account;
      await db.payoutAccount.updateMany({
        where: { userId, status: 'verified' },
        data: { status: 'replaced' },
      });
      await db.payoutAccount.update({
        where: { id },
        data: { status: 'verified', reviewedBy: staff.id, reviewedAt: new Date() },
      });
      await this.log(db, 'payout.account_verified', userId, account);
      await this.notifications.add(db, userId, 'payout_account_verified', {
        account: maskedAccount(account),
      });
    });
  }

  async refuse(staff: User, id: string, { reason }: z.output<typeof refuseSchema>): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const account = await this.lock(db, id);
      await db.payoutAccount.update({
        where: { id },
        data: { status: 'rejected', reviewedBy: staff.id, reviewedAt: new Date(), reason },
      });
      await this.log(db, 'payout.account_rejected', account.userId, account, { reason });
      await this.notifications.add(db, account.userId, 'payout_account_rejected', { reason });
    });
  }

  private async check(
    db: Prisma.TransactionClient,
    userId: string,
    account: PayoutAccountInput,
  ): Promise<void> {
    if ((await latestCheck(db, userId))?.status !== 'approved') {
      throw conflict('not_verified', 'Verify your identity before you add a payout account');
    }
    const rows = await db.payoutAccount.findMany({
      where: { userId, status: { in: ['pending', 'verified'] } },
    });
    if (rows.some(({ status }) => status === 'pending')) {
      throw conflict('account_pending', 'We are still checking the account you sent before.');
    }
    const same = rows.some(
      (row) =>
        row.provider === account.provider &&
        row.number === account.number &&
        row.accountName === account.accountName,
    );
    if (same) throw conflict('same_account', 'We already pay you on this account.');
  }

  private async lock(db: Prisma.TransactionClient, id: string): Promise<PayoutAccount> {
    const found = await db.payoutAccount.findUnique({ where: { id } });
    if (!found) throw notFound('No such account');
    await this.ledger.lock(db, found.userId);
    const account = await db.payoutAccount.findUniqueOrThrow({ where: { id } });
    if (account.status !== 'pending') {
      throw conflict('account_changed', 'Someone has already decided this. Reload the page.');
    }
    return account;
  }

  private log(
    db: Prisma.TransactionClient,
    action: string,
    userId: string,
    account: Pick<PayoutAccount, 'provider' | 'number' | 'accountName'>,
    after: Prisma.InputJsonObject = {},
  ): Promise<void> {
    return this.audit.record(db, {
      action,
      entity: 'user',
      entityId: userId,
      after: { account: maskedAccount(account), accountName: account.accountName, ...after },
    });
  }
}
