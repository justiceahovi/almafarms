import type {
  CodeSent,
  SessionTokens,
  investorSignInSchema,
  passwordChangeSchema,
  passwordResetSchema,
  signUpSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { HttpStatus, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { AppError, badRequest, conflict, unauthorized } from '../common/errors.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CodeService } from './code.service.js';
import { SessionService, type SignedIn } from './session.service.js';

const pendingSignUpSchema = z.object({
  email: z.string(),
  passwordHash: z.string(),
  termsVersion: z.string(),
  termsAcceptedAt: z.coerce.date(),
  // Pending codes issued before the change required explicit acceptance.
  termsAcceptance: z.enum(['explicit', 'continuation']).default('explicit'),
});

@Injectable()
export class InvestorAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly codes: CodeService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly limits: RateLimitService,
  ) {}

  async signUp(input: z.output<typeof signUpSchema>): Promise<CodeSent> {
    const terms = await this.prisma.setting.findUniqueOrThrow({ where: { key: 'terms_version' } });
    return this.codes.send({
      purpose: 'sign_up',
      phone: input.phone,
      deliver: true,
      payload: {
        email: input.email,
        passwordHash: await this.crypto.hashPassword(input.password),
        termsVersion: z.string().parse(terms.value),
        termsAcceptedAt: new Date().toISOString(),
        termsAcceptance: input.acceptTerms ? 'explicit' : 'continuation',
      },
    });
  }

  /** Says whether the account exists only here, to someone who has proved the phone is theirs. */
  async verifySignUp(input: z.output<typeof verifyCodeSchema>): Promise<SessionTokens> {
    const challenge = await this.codes.verify(input.challengeId, 'sign_up', input.code);
    const { termsAcceptance, ...pending } = pendingSignUpSchema.parse(challenge.payload);
    try {
      return await this.prisma.$transaction(async (db) => {
        await this.codes.consume(db, challenge.id);
        const user = await db.user.create({
          data: { role: 'investor', status: 'active', phone: challenge.phone, ...pending },
        });
        await this.audit.record(db, {
          action: 'auth.signed_up',
          entity: 'user',
          entityId: user.id,
          actorId: user.id,
          after: { role: user.role, termsVersion: pending.termsVersion, termsAcceptance },
        });
        return this.sessions.create(db, user);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict(
          'account_exists',
          'An account already uses this phone number or email. Sign in instead.',
        );
      }
      throw error;
    }
  }

  async signIn(input: z.output<typeof investorSignInSchema>): Promise<SessionTokens> {
    const limit = `investor-sign-in:${input.email}`;
    await this.limits.hit(limit, 10, 15 * 60);

    const user = await this.prisma.user.findUnique({
      where: { email: input.email, role: 'investor' },
    });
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
        'This account is suspended. Contact support.',
      );
    }
    await this.limits.clear(limit);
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

  async requestPasswordReset(phone: string): Promise<CodeSent> {
    const user = await this.prisma.user.findUnique({ where: { phone } });
    return this.codes.send({
      purpose: 'password_reset',
      phone,
      deliver: user?.status === 'active',
    });
  }

  async resetPassword(input: z.output<typeof passwordResetSchema>): Promise<void> {
    const challenge = await this.codes.verify(input.challengeId, 'password_reset', input.code);
    const passwordHash = await this.crypto.hashPassword(input.password);
    const email = await this.prisma.$transaction(async (db) => {
      await this.codes.consume(db, challenge.id);
      const user = await db.user.update({
        where: { phone: challenge.phone, status: 'active' },
        data: { passwordHash },
      });
      const sessionsEnded = await this.sessions.revoke(db, { userId: user.id });
      await this.audit.record(db, {
        action: 'auth.password_reset',
        entity: 'user',
        entityId: user.id,
        actorId: user.id,
        after: { sessionsEnded },
      });
      return user.email;
    });
    await this.limits.clear(`investor-sign-in:${email}`);
  }

  /** For investors and staff. Keeps this device signed in and ends all others. */
  async changePassword(
    { user, sessionId }: SignedIn,
    input: z.output<typeof passwordChangeSchema>,
  ): Promise<void> {
    await this.limits.hit(`password-change:${user.id}`, 5, 15 * 60);
    if (!(await this.crypto.verifyPassword(user.passwordHash, input.currentPassword))) {
      throw badRequest('wrong_password', 'Your current password is not right');
    }
    const passwordHash = await this.crypto.hashPassword(input.newPassword);
    await this.prisma.$transaction(async (db) => {
      await db.user.update({ where: { id: user.id }, data: { passwordHash } });
      const sessionsEnded = await this.sessions.revoke(db, {
        userId: user.id,
        id: { not: sessionId },
      });
      await this.audit.record(db, {
        action: 'auth.password_changed',
        entity: 'user',
        entityId: user.id,
        after: { sessionsEnded },
      });
    });
  }
}
