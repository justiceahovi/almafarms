import { createHmac } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { CryptoService } from '../crypto/crypto.service.js';

export const KYC_SIGNATURE_HEADER = 'x-kyc-signature';
const MAX_AGE_SECONDS = 5 * 60;

const callbackSchema = z.object({
  /** Our own id of the check. */
  reference: z.uuid(),
  jobId: z.string().min(1).max(200),
  passed: z.boolean(),
  checks: z.record(z.string().max(50), z.boolean()),
});
export type KycCallback = z.infer<typeof callbackSchema>;

export interface KycSubmission {
  reference: string;
  ghanaCardNumber: string;
}

/**
 * The only file that knows the identity provider. For now that is a stand-in that makes up the
 * answer and sends it back through the real webhook.
 */
@Injectable()
export class KycProvider {
  readonly name: Env['KYC_PROVIDER'];
  private readonly callbackUrl: string;
  private readonly secret: string | undefined;

  constructor(
    config: ConfigService<Env, true>,
    private readonly crypto: CryptoService,
  ) {
    this.name = config.get('KYC_PROVIDER', { infer: true });
    this.callbackUrl = config.get('KYC_CALLBACK_URL', { infer: true });
    this.secret = config.get('KYC_WEBHOOK_SECRET', { infer: true });
  }

  assertAvailable(): void {
    if (this.name === 'none') {
      throw new AppError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'kyc_unavailable',
        'We cannot check identities right now. Your details are saved. Try again later.',
      );
    }
  }

  /** Returns the provider's own id for the job. A card number ending in 9 fails the check. */
  async submit({ reference, ghanaCardNumber }: KycSubmission): Promise<string> {
    this.assertAvailable();
    const passed = !ghanaCardNumber.endsWith('9');
    const callback: KycCallback = {
      reference,
      jobId: `test-${reference}`,
      passed,
      checks: { idNumber: true, faceMatch: passed, liveness: true },
    };
    const body = JSON.stringify(callback);
    const response = await fetch(this.callbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [KYC_SIGNATURE_HEADER]: this.sign(body) },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Test identity result was refused: ${response.status}`);
    return callback.jobId;
  }

  sign(body: string, at = Math.floor(Date.now() / 1000)): string {
    if (!this.secret) throw new Error('KYC_WEBHOOK_SECRET is not set');
    return `${at}.${createHmac('sha256', this.secret).update(`${at}.${body}`).digest('base64url')}`;
  }

  /** Null when it was not signed by the provider, or is too old. */
  readCallback(body: string, signature: string | undefined): KycCallback | null {
    const at = Number(signature?.split('.')[0]);
    if (!this.secret || !signature || !Number.isInteger(at)) return null;
    if (Math.abs(Date.now() / 1000 - at) > MAX_AGE_SECONDS) return null;
    if (!this.crypto.equal(signature, this.sign(body, at))) return null;
    return callbackSchema.parse(JSON.parse(body));
  }
}
