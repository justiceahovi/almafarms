import type { AuditPage } from '@almafarms/shared';
import { type auditQuerySchema } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { requestContext } from '../common/request-context.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditRecord {
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  /** Only where nobody is signed in yet, such as sign-in itself. */
  actorId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Pass the transaction that makes the change, so the change and its log entry are saved
   * together or not at all. Never put passwords, codes, tokens or ID numbers in before/after.
   */
  async record(db: Prisma.TransactionClient, entry: AuditRecord): Promise<void> {
    const context = requestContext();
    await db.auditLog.create({
      data: {
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        before: entry.before ?? Prisma.DbNull,
        after: entry.after ?? Prisma.DbNull,
        actorId: entry.actorId ?? context?.actorId ?? null,
        ip: context?.ip ?? null,
      },
    });
    if (context) context.audited += 1;
  }

  async list(query: z.output<typeof auditQuerySchema>): Promise<AuditPage> {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(query.action && { action: { startsWith: query.action } }),
        ...(query.actorId && { actorId: query.actorId }),
        ...(query.entityId && { entityId: query.entityId }),
        ...(query.before && { id: { lt: BigInt(query.before) } }),
      },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      include: { actor: { select: { id: true, name: true, email: true, role: true } } },
    });
    const page = rows.slice(0, query.limit);
    const names = await this.namesOf(page);
    return {
      entries: page.map((row) => ({
        id: row.id.toString(),
        at: row.at.toISOString(),
        actor: row.actor,
        action: row.action,
        entity: row.entity,
        entityId: row.entityId,
        entityName: (row.entityId && names.get(row.entityId)) ?? null,
        before: row.before,
        after: row.after,
        ip: row.ip,
      })),
      next: rows.length > query.limit ? (page.at(-1)?.id.toString() ?? null) : null,
    };
  }

  /** What the people, cycles, plans and reports in these entries are called today. */
  private async namesOf(
    rows: { entity: string; entityId: string | null }[],
  ): Promise<Map<string, string>> {
    const ids = (entity: string) =>
      rows.flatMap((row) => (row.entity === entity && row.entityId ? [row.entityId] : []));
    const [people, cycles, plans, reports] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids('user') } },
        select: { id: true, name: true, email: true },
      }),
      this.prisma.cycle.findMany({ where: { id: { in: ids('cycle') } } }),
      this.prisma.planVersion.findMany({
        where: { planId: { in: ids('plan') } },
        orderBy: { version: 'asc' },
        select: { planId: true, name: true },
      }),
      this.prisma.report.findMany({
        where: { id: { in: ids('report') } },
        select: { id: true, title: true },
      }),
    ]);
    return new Map([
      ...people.map(({ id, name, email }) => [id, name ?? email] as const),
      ...cycles.map(({ id, name }) => [id, name] as const),
      ...reports.map(({ id, title }) => [id, title] as const),
      // The newest version comes last and wins.
      ...plans.map(({ planId, name }) => [planId, name] as const),
    ]);
  }
}
