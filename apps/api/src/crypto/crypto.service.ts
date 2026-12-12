import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hash, verify } from '@node-rs/argon2';
import type { Env } from '../config/env.js';

// OWASP's recommended argon2id settings: 19 MiB, 2 passes, 1 lane.
const ARGON2 = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class CryptoService {
  private readonly authSecret: Buffer;
  private readonly encryptionKey: Buffer;
  private readonly lookupKey: Buffer;
  private dummyHash?: Promise<string>;

  constructor(config: ConfigService<Env, true>) {
    const auth: string = config.get('AUTH_SECRET', { infer: true });
    const encryption: string = config.get('ENCRYPTION_KEY', { infer: true });
    this.authSecret = Buffer.from(auth, 'base64');
    this.encryptionKey = Buffer.from(encryption, 'base64');
    this.lookupKey = Buffer.from(hkdfSync('sha256', this.encryptionKey, '', 'lookup', 32));
  }

  hashPassword(password: string): Promise<string> {
    return hash(password, ARGON2);
  }

  /** Takes as long for an unknown account as for a real one, so timing reveals nothing. */
  async verifyPassword(stored: string | null | undefined, password: string): Promise<boolean> {
    this.dummyHash ??= this.hashPassword(randomBytes(16).toString('hex'));
    const matches = await verify(stored ?? (await this.dummyHash), password);
    return Boolean(stored) && matches;
  }

  newToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /** For long random tokens only. */
  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('base64url');
  }

  /** Keyed, because a 6-digit code could otherwise be guessed from its hash. */
  hashCode(challengeId: string, code: string): string {
    return createHmac('sha256', this.authSecret)
      .update(`${challengeId}:${code}`)
      .digest('base64url');
  }

  /** Finds an encrypted value again without decrypting. The key keeps it from being guessed. */
  lookupHash(value: string): string {
    return createHmac('sha256', this.lookupKey).update(value).digest('base64url');
  }

  equal(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  /** `context` ties the value to its row, so it cannot be copied to another one. */
  encrypt(plain: string, context: string): string {
    return `v1.${this.encryptBytes(Buffer.from(plain), context).toString('base64url')}`;
  }

  decrypt(value: string, context: string): string {
    if (!value.startsWith('v1.')) throw new Error('Unknown encryption version');
    return this.decryptBytes(Buffer.from(value.slice(3), 'base64url'), context).toString('utf8');
  }

  encryptBytes(plain: Uint8Array, context: string): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv).setAAD(
      Buffer.from(context),
    );
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  decryptBytes(data: Buffer, context: string): Buffer {
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, data.subarray(0, 12))
      .setAAD(Buffer.from(context))
      .setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
  }

  get signingKey(): Uint8Array {
    return this.authSecret;
  }
}
