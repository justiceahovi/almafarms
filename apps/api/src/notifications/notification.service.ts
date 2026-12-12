import type { NotificationKind, NotificationList } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EMAILED, type Payload, textOf } from './notification-text.js';

/** Rows in one INSERT, well below what Postgres accepts. */
const CHUNK = 2_000;

interface About {
  subjectId?: string;
  onceKey?: string;
}

/** Writes messages. The worker sends them on to phones and by email. */
@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass the transaction that makes the change. */
  add(
    db: Prisma.TransactionClient,
    userId: string,
    kind: NotificationKind,
    payload: Payload,
    about?: About,
  ): Promise<void> {
    return this.addAll(db, [userId], kind, payload, about);
  }

  /** The same message to many people. With a `onceKey`, only to those who never got it. */
  addAll(
    db: Prisma.TransactionClient,
    userIds: string[],
    kind: NotificationKind,
    payload: Payload,
    about?: About,
  ): Promise<void> {
    const messages = userIds.map((userId) => ({ userId, payload }));
    return this.addEach(db, kind, messages, about);
  }

  /** For many people, each with their own amounts. */
  async addEach(
    db: Prisma.TransactionClient,
    kind: NotificationKind,
    messages: { userId: string; payload: Payload }[],
    about: About = {},
  ): Promise<void> {
    const emailedAt = EMAILED.has(kind) ? null : new Date();
    for (let start = 0; start < messages.length; start += CHUNK) {
      await db.notification.createMany({
        data: messages
          .slice(start, start + CHUNK)
          .map((message) => ({ ...message, kind, emailedAt, ...about })),
        skipDuplicates: about.onceKey !== undefined,
      });
    }
  }

  /** For something taken back. Also stops messages that were not sent yet. */
  async removeAbout(db: Prisma.TransactionClient, subjectId: string): Promise<void> {
    await db.notification.deleteMany({ where: { subjectId } });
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
        const { title, body } = textOf(row.kind, row.payload);
        return {
          id: row.id,
          kind: row.kind as NotificationKind,
          subjectId: row.subjectId,
          title,
          body,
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

  /** A phone belongs to whoever signed in on it last, until that session ends. */
  async registerPhone(sessionId: string, token: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      await db.pushDevice.deleteMany({ where: { token, sessionId: { not: sessionId } } });
      await db.pushDevice.upsert({
        where: { sessionId },
        create: { sessionId, token },
        update: { token },
      });
    });
  }
}
