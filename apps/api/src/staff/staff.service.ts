import {
  STAFF_ROLES,
  type StaffInvite,
  type StaffMember,
  type inviteStaffSchema,
  staffRoleSchema,
  type updateStaffSchema,
} from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { SessionService } from '../auth/session.service.js';
import { conflict, forbidden, notFound } from '../common/errors.js';
import { CryptoService } from '../crypto/crypto.service.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const INVITE_MS = 72 * 60 * 60 * 1000;

const toMember = (user: User): StaffMember => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: staffRoleSchema.parse(user.role),
  status: user.status,
  lastSignInAt: user.lastSignInAt?.toISOString() ?? null,
  createdAt: user.createdAt.toISOString(),
});

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<StaffMember[]> {
    const users = await this.prisma.user.findMany({
      where: { role: { in: [...STAFF_ROLES] } },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
    });
    return users.map(toMember);
  }

  invite(actor: User, input: z.output<typeof inviteStaffSchema>): Promise<StaffInvite> {
    return this.oneAtATime(async (db) => {
      await this.assertSuperAdmin(db, actor);
      return this.createInvited(db, actor, input);
    });
  }

  /**
   * The first super admin, from the command line. Works only while there is no active one, and
   * gives a fresh link when run again for someone who lost theirs.
   */
  inviteFirstAdmin(name: string, email: string): Promise<StaffInvite> {
    return this.oneAtATime(async (db) => {
      if (await db.user.findFirst({ where: { role: 'super_admin', status: 'active' } })) {
        throw conflict(
          'admin_exists',
          'There is already an active super admin. Invite staff from the admin site.',
        );
      }
      const existing = await db.user.findUnique({ where: { email } });
      return existing?.role === 'super_admin'
        ? this.startOver(db, null, existing)
        : this.createInvited(db, null, { name, email, role: 'super_admin' });
    });
  }

  update(actor: User, id: string, input: z.output<typeof updateStaffSchema>): Promise<StaffMember> {
    return this.oneAtATime(async (db) => {
      await this.assertSuperAdmin(db, actor);
      const user = await this.findOther(db, actor, id);
      const role = input.role ?? user.role;
      const status = input.status ?? user.status;
      if (input.status === 'active' && (!user.passwordHash || !user.totpSecret)) {
        throw conflict('needs_invite', 'This person has not finished signing up. Send a new link.');
      }
      if (role === user.role && status === user.status) return toMember(user);

      const updated = await db.user.update({ where: { id }, data: { role, status } });
      if (status === 'suspended') {
        await this.sessions.revoke(db, { userId: id });
        await this.revokeInvites(db, id);
      }
      await this.audit.record(db, {
        action: 'staff.updated',
        entity: 'user',
        entityId: id,
        before: { role: user.role, status: user.status },
        after: { role, status },
      });
      return toMember(updated);
    });
  }

  /**
   * For a lost phone, a forgotten password or an expired invite. Clears both and starts over
   * with a new link, so there is no weaker way back in.
   */
  resetAccess(actor: User, id: string): Promise<StaffInvite> {
    return this.oneAtATime(async (db) => {
      await this.assertSuperAdmin(db, actor);
      return this.startOver(db, actor, await this.findOther(db, actor, id));
    });
  }

  private oneAtATime<T>(work: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (db) => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff-changes'))`;
      return work(db);
    });
  }

  /**
   * Checked again here, inside the lock. Nobody can change their own account either, so the
   * person making a change always remains a super admin: two of them demoting each other at the
   * same moment cannot leave the company with none.
   */
  private async assertSuperAdmin(db: Prisma.TransactionClient, actor: User): Promise<void> {
    const current = await db.user.findUnique({ where: { id: actor.id } });
    if (current?.role !== 'super_admin' || current.status !== 'active') throw forbidden();
  }

  private async findOther(db: Prisma.TransactionClient, actor: User, id: string): Promise<User> {
    const user = await db.user.findUnique({ where: { id } });
    if (!user || user.role === 'investor') throw notFound('No such staff member');
    if (user.id === actor.id) {
      throw conflict('own_account', 'Ask another super admin to change your own account');
    }
    return user;
  }

  private async createInvited(
    db: Prisma.TransactionClient,
    actor: User | null,
    input: z.output<typeof inviteStaffSchema>,
  ): Promise<StaffInvite> {
    if (await db.user.findUnique({ where: { email: input.email } })) {
      throw conflict('email_taken', 'An account already uses this email');
    }
    const user = await db.user.create({ data: { ...input, status: 'invited' } });
    await this.audit.record(db, {
      action: 'staff.invited',
      entity: 'user',
      entityId: user.id,
      after: { name: user.name, email: user.email, role: user.role },
    });
    return this.newInvite(db, user, actor);
  }

  private async startOver(
    db: Prisma.TransactionClient,
    actor: User | null,
    user: User,
  ): Promise<StaffInvite> {
    const updated = await db.user.update({
      where: { id: user.id },
      data: { status: 'invited', passwordHash: null, totpSecret: null, totpLastStep: null },
    });
    await this.sessions.revoke(db, { userId: user.id });
    await this.revokeInvites(db, user.id);
    await this.audit.record(db, {
      action: 'staff.access_reset',
      entity: 'user',
      entityId: user.id,
      before: { status: user.status },
      after: { status: 'invited' },
    });
    return this.newInvite(db, updated, actor);
  }

  private async newInvite(
    db: Prisma.TransactionClient,
    user: User,
    actor: User | null,
  ): Promise<StaffInvite> {
    const token = this.crypto.newToken();
    const invite = await db.staffInvite.create({
      data: {
        userId: user.id,
        tokenHash: this.crypto.hashToken(token),
        invitedBy: actor?.id ?? null,
        expiresAt: new Date(Date.now() + INVITE_MS),
      },
    });
    return { member: toMember(user), token, expiresAt: invite.expiresAt.toISOString() };
  }

  private async revokeInvites(db: Prisma.TransactionClient, userId: string): Promise<void> {
    await db.staffInvite.updateMany({
      where: { userId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
