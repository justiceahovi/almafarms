import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly provider: Env['SMS_PROVIDER'];

  constructor(config: ConfigService<Env, true>) {
    this.provider = config.get('SMS_PROVIDER', { infer: true });
  }

  /** True only in development, where the code is shown instead of sent. */
  get showsCodes(): boolean {
    return this.provider === 'console';
  }

  assertAvailable(): void {
    if (this.provider === 'none') {
      throw new AppError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'sms_unavailable',
        'We cannot send codes right now. Try again later.',
      );
    }
  }

  send(phone: string, message: string): void {
    this.assertAvailable();
    this.logger.log(`SMS to ${phone}: ${message}`);
  }
}
