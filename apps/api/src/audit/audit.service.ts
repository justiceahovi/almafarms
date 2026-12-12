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
    const people = await this.prisma.user.findMany({
      where: {
        id: { in: page.flatMap((r) => (r.entity === 'user' && r.entityId ? [r.entityId] : [])) },
      },
      select: { id: true, name: true, email: true },
    });
    const names = new Map(people.map((person) => [person.id, person.name ?? person.email]));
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
}
