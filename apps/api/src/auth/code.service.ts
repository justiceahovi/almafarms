import { randomInt, randomUUID } from 'node:crypto';
import type { CodeSent } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { badRequest } from '../common/errors.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { type CodeChallenge, type CodePurpose, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SmsService } from '../sms/sms.service.js';

const LIFETIME_SECONDS = 10 * 60;
const MAX_ATTEMPTS = 5;

export const codeExpired = () =>
  badRequest('code_expired', 'This code has expired. Ask for a new one.');

@Injectable()
export class CodeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly sms: SmsService,
    private readonly limits: RateLimitService,
  ) {}

  /**
   * `deliver: false` goes through the same motions without sending anything, so the reply does
   * not reveal whether a phone number has an account.
   */
  async send(input: {
    purpose: CodePurpose;
    phone: string;
    payload?: Prisma.InputJsonObject;
    deliver: boolean;
  }): Promise<CodeSent> {
    this.sms.assertAvailable();
    await this.limits.hit(`code:${input.phone}`, 4, 15 * 60);

    // Unfinished sign-ups hold an email and a password hash. Do not keep them.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await this.prisma.codeChallenge.deleteMany({ where: { expiresAt: { lt: yesterday } } });

    const id = randomUUID();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    await this.prisma.codeChallenge.create({
      data: {
        id,
        purpose: input.purpose,
        phone: input.phone,
        codeHash: this.crypto.hashCode(id, code),
        ...(input.payload && { payload: input.payload }),
        expiresAt: new Date(Date.now() + LIFETIME_SECONDS * 1000),
      },
    });
    if (input.deliver) {
      this.sms.send(
        input.phone,
        `${code} is your Almafarms code. It works for 10 minutes. Never share it, even with our staff.`,
      );
    }
    return {
      challengeId: id,
      expiresInSeconds: LIFETIME_SECONDS,
      ...(input.deliver && this.sms.showsCodes && { devCode: code }),
    };
  }

  /** Counts the attempt first, so guesses sent at the same time cannot get past the limit. */
  async verify(id: string, purpose: CodePurpose, code: string): Promise<CodeChallenge> {
    const { count } = await this.prisma.codeChallenge.updateMany({
      where: {
        id,
        purpose,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0) throw codeExpired();

    const challenge = await this.prisma.codeChallenge.findUniqueOrThrow({ where: { id } });
    if (!this.crypto.equal(challenge.codeHash, this.crypto.hashCode(id, code))) {
      throw badRequest('code_wrong', 'That code is not right. Check it and try again.');
    }
    return challenge;
  }

  /**
   * Uses the code up inside the caller's transaction, so only one caller can succeed, and drops
   * the held details, which include a password hash.
   */
  async consume(db: Prisma.TransactionClient, id: string): Promise<void> {
    const { count } = await db.codeChallenge.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: new Date(), payload: Prisma.DbNull },
    });
    if (count === 0) throw codeExpired();
  }
}
