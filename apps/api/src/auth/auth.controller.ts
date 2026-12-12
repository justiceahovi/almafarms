import {
  type Account,
  type CodeSent,
  type InviteDetails,
  type SessionTokens,
  type StaffSignIn,
  acceptInviteSchema,
  investorSignInSchema,
  inviteTokenSchema,
  passwordChangeSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  refreshSchema,
  signUpSchema,
  staffSignInSchema,
  staffTwoFactorSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { z } from 'zod';
import { NotAudited } from '../audit/audit.interceptor.js';
import { AuditService } from '../audit/audit.service.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { requestContext } from '../common/request-context.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnyRole, CurrentSession, Public } from './access.js';
import { InvestorAuthService } from './investor-auth.service.js';
import { SessionService, type SignedIn, toAccount } from './session.service.js';
import { StaffAuthService } from './staff-auth.service.js';

@Controller()
export class AuthController {
  constructor(
    private readonly investors: InvestorAuthService,
    private readonly staff: StaffAuthService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly limits: RateLimitService,
  ) {}

  @Public()
  @NotAudited('Nothing is created until the code is confirmed')
  @HttpCode(200)
  @Post('auth/sign-up')
  async signUp(
    @Body(new ZodPipe(signUpSchema)) body: z.output<typeof signUpSchema>,
  ): Promise<CodeSent> {
    await this.limitAddress();
    return this.investors.signUp(body);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/sign-up/verify')
  async verifySignUp(
    @Body(new ZodPipe(verifyCodeSchema)) body: z.output<typeof verifyCodeSchema>,
  ): Promise<SessionTokens> {
    await this.limitAddress();
    return this.investors.verifySignUp(body);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/sign-in')
  async signIn(
    @Body(new ZodPipe(investorSignInSchema)) body: z.output<typeof investorSignInSchema>,
  ): Promise<SessionTokens> {
    await this.limitAddress();
    return this.investors.signIn(body);
  }

  @Public()
  @NotAudited('Nothing changes until the code is confirmed')
  @HttpCode(200)
  @Post('auth/password-reset')
  async requestReset(
    @Body(new ZodPipe(passwordResetRequestSchema))
    body: z.output<typeof passwordResetRequestSchema>,
  ): Promise<CodeSent> {
    await this.limitAddress();
    return this.investors.requestPasswordReset(body.phone);
  }

  @Public()
  @HttpCode(204)
  @Post('auth/password-reset/confirm')
  async reset(
    @Body(new ZodPipe(passwordResetSchema)) body: z.output<typeof passwordResetSchema>,
  ): Promise<void> {
    await this.limitAddress();
    await this.investors.resetPassword(body);
  }

  @Public()
  @NotAudited('Happens every few minutes. Reuse of an old token is logged')
  @HttpCode(200)
  @Post('auth/refresh')
  refresh(
    @Body(new ZodPipe(refreshSchema)) body: z.output<typeof refreshSchema>,
  ): Promise<SessionTokens> {
    return this.sessions.refresh(body.refreshToken);
  }

  @AnyRole()
  @HttpCode(204)
  @Post('auth/sign-out')
  signOut(@CurrentSession() { user, sessionId }: SignedIn): Promise<void> {
    return this.endSessions(user.id, { id: sessionId }, 'auth.signed_out');
  }

  @AnyRole()
  @HttpCode(204)
  @Post('auth/sign-out-everywhere')
  signOutEverywhere(@CurrentSession() { user }: SignedIn): Promise<void> {
    return this.endSessions(user.id, {}, 'auth.signed_out_everywhere');
  }

  @AnyRole()
  @HttpCode(204)
  @Post('auth/password')
  changePassword(
    @CurrentSession() signedIn: SignedIn,
    @Body(new ZodPipe(passwordChangeSchema)) body: z.output<typeof passwordChangeSchema>,
  ): Promise<void> {
    return this.investors.changePassword(signedIn, body);
  }

  @AnyRole()
  @Get('me')
  me(@CurrentSession() { user }: SignedIn): Account {
    return toAccount(user);
  }

  @Public()
  @NotAudited('Often only the password step. The service logs the sign-in itself')
  @HttpCode(200)
  @Post('auth/staff/sign-in')
  async staffSignIn(
    @Body(new ZodPipe(staffSignInSchema)) body: z.output<typeof staffSignInSchema>,
  ): Promise<StaffSignIn> {
    await this.limitAddress();
    return this.staff.signIn(body);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/staff/two-factor')
  async staffTwoFactor(
    @Body(new ZodPipe(staffTwoFactorSchema)) body: z.output<typeof staffTwoFactorSchema>,
  ): Promise<SessionTokens> {
    await this.limitAddress();
    return this.staff.verifyTwoFactor(body);
  }

  // A POST, so the token stays out of web addresses and server logs.
  @Public()
  @NotAudited('Shows the invite. Accepting it is logged')
  @HttpCode(200)
  @Post('auth/staff/invite')
  async invite(
    @Body(new ZodPipe(inviteTokenSchema)) body: z.output<typeof inviteTokenSchema>,
  ): Promise<InviteDetails> {
    await this.limitAddress();
    return this.staff.inviteDetails(body.token);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/staff/invite/accept')
  async acceptInvite(
    @Body(new ZodPipe(acceptInviteSchema)) body: z.output<typeof acceptInviteSchema>,
  ): Promise<SessionTokens> {
    await this.limitAddress();
    return this.staff.acceptInvite(body);
  }

  /** Generous, because many people can share one address on a mobile network. */
  private limitAddress(): Promise<void> {
    return this.limits.hit(`address:${requestContext()?.ip ?? 'unknown'}`, 100, 15 * 60);
  }

  private async endSessions(userId: string, where: { id?: string }, action: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const sessionsEnded = await this.sessions.revoke(db, { userId, ...where });
      await this.audit.record(db, {
        action,
        entity: 'user',
        entityId: userId,
        after: { sessionsEnded },
      });
    });
  }
}
