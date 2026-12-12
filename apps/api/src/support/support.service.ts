import {
  type InvestorTicket,
  type InvestorTicketDetail,
  type InvestorTicketPage,
  type Ticket,
  type TicketDetail,
  type TicketMessage,
  type TicketQuery,
  type answerTicketSchema,
  type closeTicketSchema,
  type newTicketSchema,
  type ticketMessageSchema,
  ticketNumber,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, notFound } from '../common/errors.js';
import { nameOf } from '../funding/investor-summary.js';
import type { Prisma, SupportMessage, SupportTicket, User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const PAGE = 50;
const oldestFirst = { orderBy: { id: 'asc' } } as const;
const withInvestor = { user: { include: { profile: true } } } as const;

const toTicket = (row: SupportTicket): Ticket => ({
  id: row.id,
  number: row.number,
  kind: row.kind,
  subject: row.subject,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
  statusAt: row.statusAt.toISOString(),
});

const toMessage = (row: SupportMessage): TicketMessage => ({
  id: row.id,
  fromStaff: row.fromStaff,
  body: row.body,
  at: row.createdAt.toISOString(),
});

const toInvestorTicket = (
  row: Prisma.SupportTicketGetPayload<{ include: typeof withInvestor }>,
): InvestorTicket => ({
  ...toTicket(row),
  investor: {
    fullName: row.user.profile?.fullName ?? row.user.email,
    phone: row.user.phone,
    email: row.user.email,
    depositReference: row.user.profile?.depositReference ?? null,
  },
});

/** Questions and complaints. What was said is only ever added to. */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async mine(user: User): Promise<Ticket[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId: user.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
    return rows.map(toTicket);
  }

  async read(user: User, id: string): Promise<TicketDetail> {
    const row = await this.prisma.supportTicket.findFirst({
      where: { id, userId: user.id },
      include: { messages: oldestFirst },
    });
    if (!row) throw notFound('No such question');
    return { ...toTicket(row), messages: row.messages.map(toMessage) };
  }

  async ask(
    user: User,
    { kind, subject, body }: z.output<typeof newTicketSchema>,
  ): Promise<TicketDetail> {
    const id = await this.prisma.$transaction(async (db) => {
      const ticket = await db.supportTicket.create({
        data: {
          userId: user.id,
          kind,
          subject,
          messages: { create: { authorId: user.id, fromStaff: false, body } },
        },
      });
      await this.log(db, 'support.asked', ticket, { kind });
      return ticket.id;
    });
    return this.read(user, id);
  }

  /** Writing to a closed one opens it again. */
  async write(
    user: User,
    id: string,
    { body }: z.output<typeof ticketMessageSchema>,
  ): Promise<TicketDetail> {
    await this.prisma.$transaction(async (db) => {
      const ticket = await this.lock(db, id);
      if (ticket.userId !== user.id) throw notFound('No such question');
      await db.supportMessage.create({
        data: { ticketId: id, authorId: user.id, fromStaff: false, body },
      });
      await this.setStatus(db, ticket, 'open');
      await this.log(db, 'support.investor_wrote', ticket);
    });
    return this.read(user, id);
  }

  /** Those who have waited longest come first. Others show the latest first. */
  async list({ status, kind, after }: TicketQuery): Promise<InvestorTicketPage> {
    const direction = status === 'open' ? 'asc' : 'desc';
    const [rows, open] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where: { status, ...(kind && { kind }) },
        orderBy: [{ statusAt: direction }, { id: direction }],
        take: PAGE + 1,
        ...(after && { cursor: { id: after }, skip: 1 }),
        include: withInvestor,
      }),
      this.prisma.supportTicket.count({ where: { status: 'open' } }),
    ]);
    const page = rows.slice(0, PAGE);
    return {
      items: page.map(toInvestorTicket),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      open,
    };
  }

  async open(id: string): Promise<InvestorTicketDetail> {
    const row = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { ...withInvestor, messages: { ...oldestFirst, include: { author: true } } },
    });
    if (!row) throw notFound('No such question');
    const ticket = toInvestorTicket(row);
    return {
      ...ticket,
      messages: row.messages.map((message) => ({
        ...toMessage(message),
        author: message.fromStaff ? nameOf(message.author) : ticket.investor.fullName,
      })),
    };
  }

  async answer(
    staff: User,
    id: string,
    { body, close, seen }: z.output<typeof answerTicketSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const ticket = await this.lock(db, id, seen);
      await db.supportMessage.create({
        data: { ticketId: id, authorId: staff.id, fromStaff: true, body },
      });
      await this.setStatus(db, ticket, close ? 'closed' : 'answered');
      await this.log(db, 'support.answered', ticket, close ? { closed: true } : {});
      await this.notifications.add(
        db,
        ticket.userId,
        'support_reply',
        { subject: ticket.subject },
        { subjectId: id },
      );
    });
  }

  async close(id: string, { seen }: z.output<typeof closeTicketSchema>): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const ticket = await this.lock(db, id, seen);
      if (ticket.status === 'open') {
        throw conflict('not_answered', 'Answer the investor before you close this.');
      }
      if (ticket.status === 'closed') return;
      await this.setStatus(db, ticket, 'closed');
      await this.log(db, 'support.closed', ticket);
    });
  }

  /** With `seen`, the newest message has to be that one. */
  private async lock(
    db: Prisma.TransactionClient,
    id: string,
    seen?: string,
  ): Promise<SupportTicket> {
    await db.$queryRaw`SELECT 1 FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`;
    const ticket = await db.supportTicket.findUnique({
      where: { id },
      include: { messages: { orderBy: { id: 'desc' }, take: 1 } },
    });
    if (!ticket) throw notFound('No such question');
    if (seen && ticket.messages[0]?.id !== seen) {
      throw conflict('new_message', 'There is a new message. Reload the page and read it first.');
    }
    return ticket;
  }

  /** Someone who writes twice keeps their place in the queue. */
  private async setStatus(
    db: Prisma.TransactionClient,
    ticket: SupportTicket,
    status: SupportTicket['status'],
  ): Promise<void> {
    if (ticket.status === status && status === 'open') return;
    await db.supportTicket.update({
      where: { id: ticket.id },
      data: { status, statusAt: new Date() },
    });
  }

  private log(
    db: Prisma.TransactionClient,
    action: string,
    { number, userId }: SupportTicket,
    details: Prisma.InputJsonObject = {},
  ): Promise<void> {
    return this.audit.record(db, {
      action,
      entity: 'user',
      entityId: userId,
      after: { ticket: ticketNumber(number), ...details },
    });
  }
}
