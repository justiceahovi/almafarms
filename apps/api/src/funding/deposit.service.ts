import {
  type DepositDetail,
  type DepositItem,
  type DepositPage,
  type InvestorSummary,
  type StaffFile,
  type WaitingReceipt,
  type confirmDepositSchema,
  type depositQuerySchema,
  depositNumber,
  type recordDepositSchema,
  type refuseSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { conflict, forbidden, notFound } from '../common/errors.js';
import { isDuplicate } from '../common/prisma-errors.js';
import { DocumentService } from '../documents/document.service.js';
import type { Document, Prisma, User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toDay } from './cycle.service.js';
import { LedgerService } from './ledger.service.js';

const PAGE = 50;
const withPeople = { investor: { include: { profile: true } }, recorder: true } as const;
type DepositWithPeople = Prisma.DepositGetPayload<{ include: typeof withPeople }>;
type InvestorWithProfile = Prisma.UserGetPayload<{ include: { profile: true } }>;

/** Receipts from investors that belong to no deposit and were not set aside. */
export const waitingReceipts = {
  kind: 'deposit_receipt',
  closedAt: null,
  owner: { role: 'investor' },
  deposits: { none: { status: { not: 'rejected' } } },
} satisfies Prisma.DocumentWhereInput;

const nameOf = (staff: User): string => staff.name ?? staff.email;

const toInvestor = (user: InvestorWithProfile): InvestorSummary => ({
  id: user.id,
  fullName: user.profile?.fullName ?? user.email,
  phone: user.phone,
  depositReference: user.profile?.depositReference ?? '',
});

/** The people who entered a deposit cannot also approve it. */
const enteredBy = (deposit: { recordedBy: string; matchedBy: string | null }, staff: User) =>
  deposit.recordedBy === staff.id || deposit.matchedBy === staff.id;

const toItem = (deposit: DepositWithPeople, staff: User): DepositItem => ({
  id: deposit.id,
  number: deposit.number,
  investor: deposit.investor && toInvestor(deposit.investor),
  amountPesewas: Number(deposit.amountPesewas),
  paidOn: toDay(deposit.paidOn),
  payerName: deposit.payerName,
  bankReference: deposit.bankReference,
  status: deposit.status,
  recordedBy: nameOf(deposit.recorder),
  recordedAt: deposit.recordedAt.toISOString(),
  canConfirm: deposit.status === 'recorded' && !enteredBy(deposit, staff),
});

/** From a line on the bank statement to a credited balance. */
@Injectable()
export class DepositService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** Those waiting for someone oldest first, decided ones newest first. */
  async list(
    staff: User,
    { status, after }: z.output<typeof depositQuerySchema>,
  ): Promise<DepositPage> {
    const oldestFirst = status === 'recorded' || status === 'unmatched';
    const [rows, recorded, unmatched, receipts] = await Promise.all([
      this.prisma.deposit.findMany({
        where: { status, ...(after && { id: oldestFirst ? { gt: after } : { lt: after } }) },
        orderBy: { id: oldestFirst ? 'asc' : 'desc' },
        take: PAGE + 1,
        include: withPeople,
      }),
      this.prisma.deposit.count({ where: { status: 'recorded' } }),
      this.prisma.deposit.count({ where: { status: 'unmatched' } }),
      this.prisma.document.count({ where: waitingReceipts }),
    ]);
    const page = rows.slice(0, PAGE);
    return {
      items: page.map((row) => toItem(row, staff)),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      waiting: { recorded, unmatched, receipts },
    };
  }

  async open(staff: User, id: string): Promise<DepositDetail> {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: { ...withPeople, matcher: true, decider: true, receipt: true },
    });
    if (!deposit) throw notFound('No such deposit');
    return {
      ...toItem(deposit, staff),
      receipt: deposit.receipt && (await this.fileFor(staff, deposit.receipt)),
      matchedBy: deposit.matcher && nameOf(deposit.matcher),
      matchedAt: deposit.matchedAt?.toISOString() ?? null,
      decidedBy: deposit.decider && nameOf(deposit.decider),
      decidedAt: deposit.decidedAt?.toISOString() ?? null,
      note: deposit.note,
      balancePesewas: deposit.investorId
        ? await this.ledger.balance(this.prisma, deposit.investorId)
        : null,
    };
  }

  /** Without an investor it goes to the unmatched queue. */
  async record(staff: User, input: z.output<typeof recordDepositSchema>): Promise<{ id: string }> {
    try {
      return await this.prisma.$transaction(async (db) => {
        const same = await db.deposit.findFirst({
          where: { bankReference: input.bankReference, status: { not: 'rejected' } },
        });
        if (same) {
          throw conflict(
            'already_recorded',
            `This bank reference is already recorded as ${depositNumber(same.number)}.`,
          );
        }
        if (input.investorId) await this.findInvestor(db, input.investorId);
        if (input.receiptId) await this.takeReceipt(db, staff, input.receiptId, input.investorId);
        const deposit = await db.deposit.create({
          data: {
            investorId: input.investorId,
            amountPesewas: BigInt(input.amountPesewas),
            paidOn: new Date(input.paidOn),
            payerName: input.payerName,
            bankReference: input.bankReference,
            receiptDocumentId: input.receiptId,
            status: input.investorId ? 'recorded' : 'unmatched',
            recordedBy: staff.id,
          },
        });
        await this.log(db, 'deposit.recorded', deposit, {
          amountPesewas: input.amountPesewas,
          paidOn: input.paidOn,
          bankReference: input.bankReference,
          status: deposit.status,
        });
        return { id: deposit.id };
      });
    } catch (error) {
      // Two people recorded the same line of the statement at the same moment.
      if (isDuplicate(error)) {
        throw conflict('already_recorded', 'This payment or receipt was just recorded by someone.');
      }
      throw error;
    }
  }

  /** Says whose money an unmatched deposit is. A second person still has to confirm it. */
  async match(staff: User, id: string, investorId: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const deposit = await this.lock(db, id, ['unmatched']);
      await this.findInvestor(db, investorId);
      if (deposit.receiptDocumentId) {
        const receipt = await db.document.findUniqueOrThrow({
          where: { id: deposit.receiptDocumentId },
          include: { owner: true },
        });
        assertSameInvestor(receipt, investorId);
      }
      const matched = await db.deposit.update({
        where: { id },
        data: { investorId, status: 'recorded', matchedBy: staff.id, matchedAt: new Date() },
      });
      await this.log(db, 'deposit.matched', matched, { status: 'recorded' });
    });
  }

  /** The second person. Marks it, credits the ledger and tells the investor, all or nothing. */
  async confirm(
    staff: User,
    id: string,
    { note }: z.output<typeof confirmDepositSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const deposit = await this.lock(db, id, ['recorded']);
      if (enteredBy(deposit, staff)) {
        throw conflict(
          'second_person',
          'You entered this deposit, so someone else has to confirm it.',
        );
      }
      const { investorId, amountPesewas } = deposit;
      if (!investorId) throw new Error(`Deposit ${id} has no investor`);
      await this.ledger.lock(db, investorId);
      await db.deposit.update({
        where: { id },
        data: {
          status: 'confirmed',
          decidedBy: staff.id,
          decidedAt: new Date(),
          note: note || null,
        },
      });
      await this.ledger.creditDeposit(db, { id, investorId, amountPesewas }, staff.id);
      const balancePesewas = await this.ledger.balance(db, investorId);
      await this.log(db, 'deposit.confirmed', deposit, {
        amountPesewas: Number(amountPesewas),
        balancePesewas,
        ...(note && { note }),
      });
      await this.notifications.add(db, investorId, 'deposit_credited', {
        amountPesewas: Number(amountPesewas),
        balancePesewas,
      });
    });
  }

  /** Also for the person who recorded it, to undo a typing mistake. */
  async reject(staff: User, id: string, { reason }: z.output<typeof refuseSchema>): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const deposit = await this.lock(db, id, ['recorded', 'unmatched']);
      await db.deposit.update({
        where: { id },
        data: { status: 'rejected', decidedBy: staff.id, decidedAt: new Date(), note: reason },
      });
      await this.log(db, 'deposit.rejected', deposit, { reason });
    });
  }

  async receipts(staff: User): Promise<WaitingReceipt[]> {
    const rows = await this.prisma.document.findMany({
      where: waitingReceipts,
      orderBy: { id: 'asc' },
      take: 100,
      include: { owner: { include: { profile: true } } },
    });
    return Promise.all(
      rows.map(async (row) => ({
        ...(await this.fileFor(staff, row)),
        investor: toInvestor(row.owner),
        uploadedAt: row.createdAt.toISOString(),
      })),
    );
  }

  /** For a receipt that belongs to no payment, such as a photo of something else. */
  async closeReceipt(
    staff: User,
    id: string,
    { reason }: z.output<typeof refuseSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT 1 FROM documents WHERE id = ${id}::uuid FOR UPDATE`;
      const receipt = await db.document.findFirst({ where: { id, ...waitingReceipts } });
      if (!receipt) throw notFound('This receipt is no longer waiting. Reload the page.');
      await db.document.update({
        where: { id },
        data: { closedAt: new Date(), closedBy: staff.id },
      });
      await this.audit.record(db, {
        action: 'deposit.receipt_set_aside',
        entity: 'user',
        entityId: receipt.ownerId,
        after: { reason },
      });
      await this.notifications.add(db, receipt.ownerId, 'receipt_not_used', { reason });
    });
  }

  /** By name, phone or deposit reference. Only people who may send money. */
  async searchInvestors(q: string): Promise<InvestorSummary[]> {
    // Numbers are stored as +233 and then what follows the first 0, also when only part is typed.
    const phone = q.replace(/[\s-]/g, '').replace(/^(\+?233|0)/, '');
    const users = await this.prisma.user.findMany({
      where: {
        role: 'investor',
        profile: { depositReference: { not: null } },
        OR: [
          { profile: { fullName: { contains: q, mode: 'insensitive' } } },
          { profile: { depositReference: { contains: q, mode: 'insensitive' } } },
          ...(/^\d{3,}$/.test(phone) ? [{ phone: { contains: phone } }] : []),
        ],
      },
      orderBy: { name: 'asc' },
      take: 10,
      include: { profile: true },
    });
    return users.map(toInvestor);
  }

  private async fileFor(staff: User, document: Document): Promise<StaffFile> {
    return {
      id: document.id,
      contentType: document.contentType,
      link: await this.documents.link(document, staff),
    };
  }

  private async findInvestor(db: Prisma.TransactionClient, id: string): Promise<void> {
    const found = await db.user.findFirst({
      where: { id, role: 'investor', profile: { depositReference: { not: null } } },
    });
    if (!found) throw notFound('No such investor');
  }

  private async takeReceipt(
    db: Prisma.TransactionClient,
    staff: User,
    id: string,
    investorId: string | null,
  ): Promise<void> {
    await db.$queryRaw`SELECT 1 FROM documents WHERE id = ${id}::uuid FOR UPDATE`;
    const receipt = await db.document.findFirst({
      where: { id, kind: 'deposit_receipt', closedAt: null, deposits: waitingReceipts.deposits },
      include: { owner: true },
    });
    if (!receipt) {
      throw conflict(
        'receipt_used',
        'This receipt was already used or set aside. Reload the page.',
      );
    }
    if (receipt.owner.role !== 'investor' && receipt.ownerId !== staff.id) throw forbidden();
    assertSameInvestor(receipt, investorId);
  }

  private async lock(db: Prisma.TransactionClient, id: string, open: ('recorded' | 'unmatched')[]) {
    await db.$queryRaw`SELECT 1 FROM deposits WHERE id = ${id}::uuid FOR UPDATE`;
    const deposit = await db.deposit.findUnique({ where: { id } });
    if (!deposit) throw notFound('No such deposit');
    if (!open.some((status) => status === deposit.status)) {
      throw conflict(
        'deposit_changed',
        'Someone has already changed this deposit. Reload the page.',
      );
    }
    return deposit;
  }

  /** Filed under the investor when they are known, so their log shows all their money. */
  private log(
    db: Prisma.TransactionClient,
    action: string,
    { number, investorId }: { number: number; investorId: string | null },
    after: Prisma.InputJsonObject,
  ): Promise<void> {
    const deposit = depositNumber(number);
    return this.audit.record(db, {
      action,
      ...(investorId
        ? { entity: 'user', entityId: investorId }
        : { entity: 'deposit', entityId: deposit }),
      after: { deposit, ...after },
    });
  }
}

/** A receipt from an investor can only go with their own money. Staff uploads fit anyone. */
function assertSameInvestor(
  { owner }: { owner: Pick<User, 'id' | 'role'> },
  investorId: string | null,
): void {
  if (owner.role === 'investor' && owner.id !== investorId) {
    throw conflict('receipt_other_investor', 'This receipt came from another investor.');
  }
}
