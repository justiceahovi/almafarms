import {
  type InviteDetails,
  type SessionTokens,
  type StaffTicket,
  type acceptInviteSchema,
  type staffSignInSchema,
  type staffTwoFactorSchema,
  staffRoleSchema,
} from '@almafarms/shared';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { AppError, badRequest, unauthorized } from '../common/errors.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { matchTotp, newTotpSecret, totpUri } from '../crypto/totp.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionService } from './session.service.js';

const TICKET = 'staff-two-factor';
const TICKET_SECONDS = 5 * 60;

const badInvite = () =>
  badRequest(
    'invite_invalid',
    'This invite link has expired or was already used. Ask for a new one.',
  );
const badCode = () =>
  badRequest('code_wrong', 'That code is not right. Wait for the next one and try again.');

@Injectable()
export class StaffAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly limits: RateLimitService,
  ) {}

  /** Step 1. The ticket only allows step 2. It gives no access by itself. */
  async signIn(input: z.output<typeof staffSignInSchema>): Promise<StaffTicket> {
    await this.limits.hit(`sign-in:${input.email}`, 10, 15 * 60);
    const found = await this.prisma.user.findUnique({ where: { email: input.email } });
    const user = found?.role === 'investor' ? null : found;
    const matches = await this.crypto.verifyPassword(user?.passwordHash, input.password);
    if (!user || !matches) {
      await this.audit.record(this.prisma, {
        action: 'auth.sign_in_failed',
        entity: 'user',
        entityId: user?.id ?? null,
      });
      throw unauthorized('wrong_credentials', 'The email or password is not right');
    }
    if (user.status !== 'active') {
      throw new AppError(
        HttpStatus.FORBIDDEN,
        'account_suspended',
        'This account is suspended. Ask a super admin.',
      );
    }
    return { ticket: await this.sessions.sign({ sub: user.id }, TICKET, TICKET_SECONDS) };
  }

  /** Step 2. */
  async verifyTwoFactor(input: z.output<typeof staffTwoFactorSchema>): Promise<SessionTokens> {
    const ticket = await this.sessions.verify(input.ticket, TICKET);
    if (!ticket?.sub) throw unauthorized('ticket_expired', 'That took too long. Sign in again.');
    const limit = `two-factor:${ticket.sub}`;
    await this.limits.hit(limit, 5, 5 * 60);

    const user = await this.prisma.user.findUnique({ where: { id: ticket.sub } });
    if (user?.status !== 'active' || !user.totpSecret) {
      throw unauthorized('ticket_expired', 'Sign in again.');
    }
    const step = matchTotp(this.crypto.decrypt(user.totpSecret, user.id), input.code);
    // Moves forward only, so a code someone saw over a shoulder is already spent.
    const { count } =
      step === null
        ? { count: 0 }
        : await this.prisma.user.updateMany({
            where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
            data: { totpLastStep: step },
          });
    if (count === 0) {
      await this.audit.record(this.prisma, {
        action: 'auth.two_factor_failed',
        entity: 'user',
        entityId: user.id,
      });
      throw badCode();
    }
    await this.limits.clear(limit);
    await this.limits.clear(`sign-in:${user.email}`);
    return this.prisma.$transaction(async (db) => {
      await this.audit.record(db, {
        action: 'auth.signed_in',
        entity: 'user',
        entityId: user.id,
        actorId: user.id,
      });
      return this.sessions.create(db, user);
    });
  }

  /** What the invite page shows. Opening the link twice keeps the same two-factor secret. */
  async inviteDetails(token: string): Promise<InviteDetails> {
    const { user } = await this.findInvite(token);
    let secret = user.totpSecret ? this.crypto.decrypt(user.totpSecret, user.id) : null;
    if (!secret) {
      const created = newTotpSecret();
      const { count } = await this.prisma.user.updateMany({
        where: { id: user.id, status: 'invited', totpSecret: null },
        data: { totpSecret: this.crypto.encrypt(created, user.id) },
      });
      // Lost a race with another tab. Read what that one saved.
      if (count === 0) return this.inviteDetails(token);
      secret = created;
    }
    return {
      name: user.name ?? '',
      email: user.email,
      role: staffRoleSchema.parse(user.role),
      totpSecret: secret,
      totpUri: totpUri(secret, user.email),
    };
  }

  /** Password and two-factor are set together, so no staff account is ever without both. */
  async acceptInvite(input: z.output<typeof acceptInviteSchema>): Promise<SessionTokens> {
    const invite = await this.findInvite(input.token);
    const { user } = invite;
    await this.limits.hit(`two-factor:${user.id}`, 10, 5 * 60);
    if (!user.totpSecret) throw badInvite();
    const step = matchTotp(this.crypto.decrypt(user.totpSecret, user.id), input.code);
    if (step === null) throw badCode();
    const passwordHash = await this.crypto.hashPassword(input.password);

    return this.prisma.$transaction(async (db) => {
      const { count } = await db.staffInvite.updateMany({
        where: { id: invite.id, acceptedAt: null, revokedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (count === 0) throw badInvite();
      const active = await db.user.update({
        where: { id: user.id, status: 'invited' },
        data: { passwordHash, totpLastStep: step, status: 'active' },
      });
      await this.audit.record(db, {
        action: 'staff.invite_accepted',
        entity: 'user',
        entityId: user.id,
        actorId: user.id,
        before: { status: 'invited' },
        after: { status: 'active' },
      });
      return this.sessions.create(db, active);
    });
  }

  private async findInvite(token: string) {
    const invite = await this.prisma.staffInvite.findUnique({
      where: { tokenHash: this.crypto.hashToken(token) },
      include: { user: true },
    });
    if (
      !invite ||
      invite.acceptedAt ||
      invite.revokedAt ||
      invite.expiresAt <= new Date() ||
      invite.user.status !== 'invited'
    ) {
      throw badInvite();
    }
    return invite;
  }
}
