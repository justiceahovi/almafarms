import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Transporter, createTransport } from 'nodemailer';
import type { Env } from '../config/env.js';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** The address does not exist or refuses our mail, so sending again would not help. */
export class EmailRefused extends Error {}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly provider: Env['EMAIL_PROVIDER'];
  private readonly from: string | undefined;
  private readonly transport: Transporter | null;

  constructor(config: ConfigService<Env, true>) {
    this.provider = config.get('EMAIL_PROVIDER', { infer: true });
    this.from = config.get('EMAIL_FROM', { infer: true });
    const url: string | undefined = config.get('SMTP_URL', { infer: true });
    this.transport =
      this.provider === 'smtp' && url
        ? createTransport({ url, connectionTimeout: 15_000, socketTimeout: 30_000 })
        : null;
  }

  async send({ to, subject, text }: Email): Promise<void> {
    if (this.provider === 'console') this.logger.log(`Email to ${to}: ${subject}\n${text}`);
    if (!this.transport) return;
    try {
      await this.transport.sendMail({ from: this.from, to, subject, text });
    } catch (error) {
      const { code, responseCode, message } = error as Error & {
        code?: string;
        responseCode?: number;
      };
      if (code === 'EENVELOPE' && (responseCode ?? 0) >= 500) throw new EmailRefused(message);
      throw error;
    }
  }
}
