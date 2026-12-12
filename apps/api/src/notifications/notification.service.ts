import {
  type Notification,
  type NotificationKind,
  type NotificationList,
  formatGhs,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Payload = Partial<
  Record<'reason' | 'depositReference', string> & Record<'amountPesewas' | 'balancePesewas', number>
>;

const TEXT: Record<NotificationKind, (payload: Payload) => Pick<Notification, 'title' | 'body'>> = {
  kyc_approved: ({ depositReference }) => ({
    title: 'Your identity is verified',
    body: `Your deposit reference is ${depositReference ?? ''}. Quote it on every bank transfer.`,
  }),
  kyc_rejected: ({ reason }) => ({
    title: 'We could not verify your identity',
    body: reason ?? '',
  }),
  kyc_more_info: ({ reason }) => ({
    title: 'We need something more from you',
    body: reason ?? '',
  }),
  deposit_credited: ({ amountPesewas = 0, balancePesewas = 0 }) => ({
    title: 'Deposit credited',
    body: `${formatGhs(amountPesewas)} was added. Your balance is ${formatGhs(balancePesewas)}.`,
  }),
  receipt_not_used: ({ reason }) => ({
    title: 'We could not use your receipt',
    body: reason ?? '',
  }),
};

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass the transaction that makes the change. */
  async add(
    db: Prisma.TransactionClient,
    userId: string,
    kind: NotificationKind,
    payload: Payload,
  ): Promise<void> {
    await db.notification.create({ data: { userId, kind, payload } });
  }

  async list(userId: string): Promise<NotificationList> {
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { id: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      items: rows.map((row) => {
        const kind = row.kind as NotificationKind;
        return {
          id: row.id,
          kind,
          ...TEXT[kind](row.payload as Payload),
          createdAt: row.createdAt.toISOString(),
          read: row.readAt !== null,
        };
      }),
      unread,
    };
  }

  async markRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
