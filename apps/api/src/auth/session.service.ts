import type { Account, SessionTokens } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { type JWTPayload, SignJWT, jwtVerify } from 'jose';
import { AuditService } from '../audit/audit.service.js';
import { unauthorized } from '../common/errors.js';
import { requestContext } from '../common/request-context.js';
import { CryptoService } from '../crypto/crypto.service.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ISSUER = 'almafarms';
const ACCESS_SECONDS = 15 * 60;
const INVESTOR_SESSION_MS = 60 * 24 * 60 * 60 * 1000;
/** Staff sign in again every working day. */
const STAFF_SESSION_MS = 12 * 60 * 60 * 1000;
/**
 * A phone that loses its connection mid-refresh never sees the new token and retries with the
 * old one. Within this time that is treated as a retry, not as theft.
 */
const REUSE_GRACE_MS = 20_000;

const expired = () => unauthorized('session_expired', 'Sign in again to continue');

export interface SignedIn {
  user: User;
  sessionId: string;
}

export const toAccount = (user: User): Account => ({
  id: user.id,
  role: user.role,
  name: user.name,
  email: user.email,
  phone: user.phone,
});

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  async create(db: Prisma.TransactionClient, user: User): Promise<SessionTokens> {
    const context = requestContext();
    const lifetime = user.role === 'investor' ? INVESTOR_SESSION_MS : STAFF_SESSION_MS;
    const session = await db.session.create({
      data: {
        userId: user.id,
        ip: context?.ip ?? null,
        userAgent: context?.userAgent ?? null,
        expiresAt: new Date(Date.now() + lifetime),
      },
    });
    await db.user.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } });
    return this.issue(db, user, session);
  }

  async refresh(refreshToken: string): Promise<SessionTokens> {
    const hash = this.crypto.hashToken(refreshToken);
    const tokens = await this.prisma.$transaction(async (db) => {
      const found = await db.refreshToken.findUnique({
        where: { hash },
        include: { session: { include: { user: true } } },
      });
      if (!found || !this.isLive(found.session, found.session.user)) return null;

      const { session } = found;
      if (found.usedAt && Date.now() - found.usedAt.getTime() > REUSE_GRACE_MS) {
        // Someone holds a copy. End the session for both, and commit that, so no throw here.
        await this.revoke(db, { id: session.id });
        await this.audit.record(db, {
          action: 'auth.refresh_token_reused',
          entity: 'user',
          entityId: session.userId,
          after: { sessionId: session.id },
        });
        return null;
      }
      await db.refreshToken.updateMany({
        where: { hash, usedAt: null },
        data: { usedAt: new Date() },
      });
      return this.issue(db, session.user, session);
    });
    if (!tokens) throw expired();
    return tokens;
  }

  /** Reads the session on every request, so suspending someone works at once. */
  async authenticate(accessToken: string): Promise<SignedIn> {
    const payload = await this.verify(accessToken, 'access');
    const session =
      typeof payload?.sid === 'string'
        ? await this.prisma.session.findUnique({
            where: { id: payload.sid },
            include: { user: true },
          })
        : null;
    if (!session || !this.isLive(session, session.user)) throw expired();
    return { user: session.user, sessionId: session.id };
  }

  async revoke(db: Prisma.TransactionClient, where: Prisma.SessionWhereInput): Promise<number> {
    const { count } = await db.session.updateMany({
      where: { ...where, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count;
  }

  sign(claims: JWTPayload, audience: string, seconds: number): Promise<string> {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(`${seconds}s`)
      .sign(this.crypto.signingKey);
  }

  /** The audience keeps one kind of token from being used as another. */
  async verify(token: string, audience: string): Promise<JWTPayload | null> {
    try {
      const { payload } = await jwtVerify(token, this.crypto.signingKey, {
        issuer: ISSUER,
        audience,
        algorithms: ['HS256'],
      });
      return payload;
    } catch {
      return null;
    }
  }

  private isLive(session: { revokedAt: Date | null; expiresAt: Date }, user: User): boolean {
    return !session.revokedAt && session.expiresAt > new Date() && user.status === 'active';
  }

  private async issue(
    db: Prisma.TransactionClient,
    user: User,
    session: { id: string; expiresAt: Date },
  ): Promise<SessionTokens> {
    const refreshToken = this.crypto.newToken();
    await db.refreshToken.create({
      data: { hash: this.crypto.hashToken(refreshToken), sessionId: session.id },
    });
    return {
      accessToken: await this.sign({ sid: session.id }, 'access', ACCESS_SECONDS),
      accessExpiresInSeconds: ACCESS_SECONDS,
      refreshToken,
      refreshExpiresAt: session.expiresAt.toISOString(),
      account: toAccount(user),
    };
  }
}
