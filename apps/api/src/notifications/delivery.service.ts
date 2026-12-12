import type { NotificationKind } from '@almafarms/shared';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailRefused, EmailService } from './email.service.js';
import { textOf } from './notification-text.js';
import {
  MAX_PUSHES,
  MAX_TICKETS,
  type PushMessage,
  PushRefused,
  PushService,
} from './push.service.js';

const PHONES_EACH = 4;
const EMAILS_AT_ONCE = 50;
/** Later than this a message is old news. It is still in the app. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;
/** The push service needs a while to hear back from Google and Apple. */
const RECEIPT_AFTER_MS = 15 * 60 * 1000;

const NEVER_ASKS = 'We never ask for your password or a code by email.';

const isFresh = (createdAt: Date): boolean => createdAt.getTime() > Date.now() - GIVE_UP_AFTER_MS;

/** Sends written messages on to phones and by email. Runs in the worker, one run at a time. */
@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly email: EmailService,
  ) {}

  /** A problem with one way of sending does not hold up the other. What is left waits. */
  async run(): Promise<void> {
    const results = await Promise.allSettled([this.pushAll(), this.emailAll(), this.checkPhones()]);
    const errors = results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason as Error] : [],
    );
    if (errors.length > 0) {
      throw new AggregateError(errors, errors.map(({ message }) => message).join('; '));
    }
  }

  private async pushAll(): Promise<void> {
    for (;;) {
      const rows = await this.prisma.notification.findMany({
        where: { pushedAt: null },
        orderBy: { id: 'asc' },
        take: MAX_PUSHES / PHONES_EACH,
        include: {
          user: {
            include: {
              sessions: {
                where: {
                  revokedAt: null,
                  expiresAt: { gt: new Date() },
                  pushDevice: { isNot: null },
                },
                orderBy: { id: 'desc' },
                take: PHONES_EACH,
                include: { pushDevice: true },
              },
            },
          },
        },
      });
      if (rows.length === 0) return;

      const messages = rows
        .filter(({ user, createdAt }) => user.status === 'active' && isFresh(createdAt))
        .flatMap(({ user, kind, subjectId, payload }) => {
          const { title, outside: body } = textOf(kind, payload);
          const data = { kind: kind as NotificationKind, subjectId };
          return user.sessions.flatMap(({ pushDevice }) =>
            pushDevice ? [{ to: pushDevice.token, title, body, data }] : [],
          );
        });
      await this.pushBatch(messages);
      await this.prisma.notification.updateMany({
        where: { id: { in: rows.map(({ id }) => id) } },
        data: { pushedAt: new Date() },
      });
    }
  }

  private async pushBatch(messages: PushMessage[]): Promise<void> {
    try {
      const answers = await this.push.send(messages);
      for (const [index, { id, details, message }] of answers.entries()) {
        const token = messages[index]?.to ?? '';
        if (id) {
          await this.prisma.pushDevice.updateMany({
            where: { token },
            data: { ticketId: id, ticketAt: new Date() },
          });
        } else {
          await this.refused(token, details?.error, message);
        }
      }
    } catch (error) {
      if (!(error instanceof PushRefused)) throw error;
      // For example missing credentials. Trying these again would hold up everything after them.
      this.logger.error(error.message);
    }
  }

  private async emailAll(): Promise<void> {
    for (;;) {
      const rows = await this.prisma.notification.findMany({
        where: { emailedAt: null },
        orderBy: { id: 'asc' },
        take: EMAILS_AT_ONCE,
        include: { user: true },
      });
      if (rows.length === 0) return;
      for (const { id, kind, payload, createdAt, user } of rows) {
        if (user.status === 'active' && isFresh(createdAt)) {
          const { title, outside } = textOf(kind, payload);
          try {
            await this.email.send({
              to: user.email,
              subject: title,
              text: [`${title}.`, outside, NEVER_ASKS, 'Almafarms'].join('\n\n'),
            });
          } catch (error) {
            if (!(error instanceof EmailRefused)) throw error;
            this.logger.warn(`An email to user ${user.id} was refused`);
          }
        }
        // One by one, so a stop half-way sends at most one email twice.
        await this.prisma.notification.updateMany({
          where: { id },
          data: { emailedAt: new Date() },
        });
      }
    }
  }

  /** Finds phones where the app was removed or messages were turned off. */
  private async checkPhones(): Promise<void> {
    const phones = await this.prisma.pushDevice.findMany({
      where: { ticketAt: { lt: new Date(Date.now() - RECEIPT_AFTER_MS) } },
      orderBy: { ticketAt: 'asc' },
      take: MAX_TICKETS,
    });
    const tickets = phones.flatMap(({ ticketId }) => ticketId ?? []);
    if (tickets.length === 0) return;
    const receipts = await this.push.receipts(tickets);
    for (const { token, ticketId } of phones) {
      const receipt = receipts.get(ticketId ?? '');
      if (receipt?.status === 'error') {
        await this.refused(token, receipt.details?.error, receipt.message);
      }
    }
    await this.prisma.pushDevice.updateMany({
      where: { ticketId: { in: tickets } },
      data: { ticketId: null, ticketAt: null },
    });
  }

  private async refused(token: string, code = 'unknown', message = ''): Promise<void> {
    if (code === 'DeviceNotRegistered') {
      await this.prisma.pushDevice.deleteMany({ where: { token } });
    } else {
      // Most others are a mistake in our own set-up, such as wrong credentials.
      this.logger.error(`A push message failed: ${code} ${message}`);
    }
  }
}
