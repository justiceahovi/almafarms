import type {
  Report as ReportView,
  ReportDetail,
  StaffReport,
  StaffReportDetail,
  StaffReportPage,
  refuseSchema,
  reportEditSchema,
  reportQuerySchema,
  reportRevisionSchema,
  reportSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { DocumentService } from '../documents/document.service.js';
import { nameOf } from '../funding/investor-summary.js';
import type { Document, Prisma, Report, User } from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const PAGE = 50;
/** One for each investor is written while publishing, which can take a moment. */
const PUBLISH_TIMEOUT_MS = 60_000;

const withPeople = { cycle: true, author: true, publisher: true } as const;
const activeInvestors = { role: 'investor', status: 'active' } as const;

const toReport = (row: Prisma.ReportGetPayload<{ include: { cycle: true } }>): ReportView => ({
  id: row.id,
  title: row.title,
  cycleName: row.cycle.name,
  publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
  hasPdf: row.pdfDocumentId !== null,
});

const toStaffReport = (
  row: Prisma.ReportGetPayload<{ include: typeof withPeople }>,
): StaffReport => ({
  id: row.id,
  title: row.title,
  cycleId: row.cycleId,
  cycleName: row.cycle.name,
  status: row.status,
  createdBy: nameOf(row.author),
  createdAt: row.createdAt.toISOString(),
  publishedBy: row.publisher && nameOf(row.publisher),
  publishedAt: row.publishedAt?.toISOString() ?? null,
});

@Injectable()
export class ReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /** For investors, newest first. */
  async published(): Promise<ReportView[]> {
    const rows = await this.prisma.report.findMany({
      where: { status: 'published' },
      orderBy: { publishedAt: 'desc' },
      take: 100,
      include: { cycle: true },
    });
    return rows.map(toReport);
  }

  async read(id: string): Promise<ReportDetail> {
    const row = await this.findPublished(id);
    return { ...toReport(row), body: row.body };
  }

  async pdfLink(id: string): Promise<{ link: string }> {
    const { pdf } = await this.findPublished(id);
    if (!pdf) throw notFound('This report has no PDF');
    return { link: await this.documents.outsideLink(pdf) };
  }

  async list({ status, after }: z.output<typeof reportQuerySchema>): Promise<StaffReportPage> {
    const [rows, drafts] = await Promise.all([
      this.prisma.report.findMany({
        where: { status },
        orderBy: status === 'draft' ? { id: 'desc' } : [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: PAGE + 1,
        ...(after && { cursor: { id: after }, skip: 1 }),
        include: withPeople,
      }),
      this.prisma.report.count({ where: { status: 'draft' } }),
    ]);
    const page = rows.slice(0, PAGE);
    return {
      items: page.map(toStaffReport),
      next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
      drafts,
    };
  }

  async open(staff: User, id: string): Promise<StaffReportDetail> {
    const row = await this.prisma.report.findUnique({
      where: { id },
      include: { ...withPeople, pdf: true },
    });
    if (!row) throw notFound('No such report');
    return {
      ...toStaffReport(row),
      body: row.body,
      revision: row.revision,
      pdf: row.pdf && {
        id: row.pdf.id,
        contentType: row.pdf.contentType,
        link: await this.documents.link(row.pdf, staff),
      },
      investors:
        row.status === 'draft'
          ? await this.prisma.user.count({ where: activeInvestors })
          : await this.prisma.notification.count({ where: { subjectId: id } }),
      withdrawReason: row.withdrawReason,
      withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
    };
  }

  async create(staff: User, input: z.output<typeof reportSchema>): Promise<{ id: string }> {
    return this.prisma.$transaction(async (db) => {
      await this.checkCycle(db, input.cycleId);
      const report = await db.report.create({ data: { ...input, createdBy: staff.id } });
      await this.log(db, 'report.created', report);
      return { id: report.id };
    });
  }

  async update(
    id: string,
    { revision, ...input }: z.output<typeof reportEditSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const before = await this.lockDraft(db, id, revision);
      await this.checkCycle(db, input.cycleId);
      const after = await db.report.update({
        where: { id },
        data: { ...input, revision: { increment: 1 } },
      });
      await this.log(db, 'report.updated', after, { title: before.title });
    });
  }

  async setPdf(staff: User, id: string, body: AsyncIterable<Buffer>): Promise<void> {
    const content = await this.documents.readPdf(body);
    const old = await this.documents.withFiles([content], 'application/pdf', ([file]) =>
      this.prisma.$transaction(async (db) => {
        await this.lockDraft(db, id);
        const document = await db.document.create({
          data: { ownerId: staff.id, kind: 'report_pdf', ...file! },
        });
        return this.replacePdf(db, id, document.id);
      }),
    );
    if (old) await this.documents.discard(old.storageKey);
  }

  async removePdf(id: string): Promise<void> {
    const old = await this.prisma.$transaction(async (db) => {
      await this.lockDraft(db, id);
      return this.replacePdf(db, id, null);
    });
    if (old) await this.documents.discard(old.storageKey);
  }

  /** Shows it to every investor and writes each of them a message. */
  async publish(
    staff: User,
    id: string,
    { revision }: z.output<typeof reportRevisionSchema>,
  ): Promise<void> {
    await this.prisma.$transaction(
      async (db) => {
        await this.lockDraft(db, id, revision);
        const report = await db.report.update({
          where: { id },
          data: { status: 'published', publishedBy: staff.id, publishedAt: new Date() },
        });
        const investors = await db.user.findMany({
          where: activeInvestors,
          select: { id: true },
        });
        await this.notifications.addAll(
          db,
          investors.map((investor) => investor.id),
          'report_published',
          { subject: report.title },
          { subjectId: id },
        );
        await this.log(db, 'report.published', report, undefined, { investors: investors.length });
      },
      { timeout: PUBLISH_TIMEOUT_MS },
    );
  }

  /** Takes it out of the app, with the messages about it. It stays on record for staff. */
  async withdraw(id: string, { reason }: z.output<typeof refuseSchema>): Promise<void> {
    await this.prisma.$transaction(
      async (db) => {
        const { status } = await this.lock(db, id);
        if (status !== 'published') throw changed();
        const report = await db.report.update({
          where: { id },
          data: { status: 'withdrawn', withdrawReason: reason, withdrawnAt: new Date() },
        });
        await this.notifications.removeAbout(db, id);
        await this.log(db, 'report.withdrawn', report, undefined, { reason });
      },
      { timeout: PUBLISH_TIMEOUT_MS },
    );
  }

  private async findPublished(id: string) {
    const row = await this.prisma.report.findFirst({
      where: { id, status: 'published' },
      include: { cycle: true, pdf: true },
    });
    if (!row) throw notFound('This report is not available any more');
    return row;
  }

  private async checkCycle(db: Prisma.TransactionClient, id: string): Promise<void> {
    const cycle = await db.cycle.findUnique({ where: { id } });
    if (!cycle) throw badRequest('no_such_cycle', 'Choose a cycle');
  }

  private async lock(db: Prisma.TransactionClient, id: string): Promise<Report> {
    await db.$queryRaw`SELECT 1 FROM reports WHERE id = ${id}::uuid FOR UPDATE`;
    const report = await db.report.findUnique({ where: { id } });
    if (!report) throw notFound('No such report');
    return report;
  }

  /** With a revision it also insists that nobody changed the report since it was shown. */
  private async lockDraft(
    db: Prisma.TransactionClient,
    id: string,
    revision?: number,
  ): Promise<Report> {
    const report = await this.lock(db, id);
    if (report.status !== 'draft' || (revision && revision !== report.revision)) throw changed();
    return report;
  }

  private async replacePdf(
    db: Prisma.TransactionClient,
    id: string,
    pdfDocumentId: string | null,
  ): Promise<Document | null> {
    const { pdf: old } = await db.report.findUniqueOrThrow({
      where: { id },
      include: { pdf: true },
    });
    const report = await db.report.update({
      where: { id },
      data: { pdfDocumentId, revision: { increment: 1 } },
    });
    if (old) await db.document.delete({ where: { id: old.id } });
    await this.log(db, pdfDocumentId ? 'report.pdf_added' : 'report.pdf_removed', report);
    return old;
  }

  private log(
    db: Prisma.TransactionClient,
    action: string,
    { id, title }: Report,
    before?: Prisma.InputJsonObject,
    details: Prisma.InputJsonObject = {},
  ): Promise<void> {
    return this.audit.record(db, {
      action,
      entity: 'report',
      entityId: id,
      ...(before && { before }),
      after: { title, ...details },
    });
  }
}

const changed = () => conflict('report_changed', 'This report has changed. Reload the page.');
