import type { PushData } from '@almafarms/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Env } from '../config/env.js';

const API = 'https://exp.host/--/api/v2/push';
const TIMEOUT_MS = 15_000;
/** What the service accepts in one request. */
export const MAX_PUSHES = 100;
export const MAX_TICKETS = 1_000;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: PushData;
}

const answerSchema = z.object({
  status: z.enum(['ok', 'error']),
  id: z.string().optional(),
  message: z.string().optional(),
  details: z.object({ error: z.string().optional() }).optional(),
});
export type PushAnswer = z.infer<typeof answerSchema>;

/** The service would refuse the same request again, so there is no point in repeating it. */
export class PushRefused extends Error {}

/** Expo's push service, which passes messages on to Google and Apple. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly provider: Env['PUSH_PROVIDER'];
  private readonly accessToken: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.provider = config.get('PUSH_PROVIDER', { infer: true });
    this.accessToken = config.get('EXPO_ACCESS_TOKEN', { infer: true });
  }

  /** One answer for each message, in the same order. Empty when nothing was really sent. */
  async send(messages: PushMessage[]): Promise<PushAnswer[]> {
    if (this.provider !== 'expo') {
      if (this.provider === 'console') {
        for (const { title, body } of messages) this.logger.log(`Push: ${title}. ${body}`);
      }
      return [];
    }
    if (messages.length === 0) return [];
    const body = messages.map((message) => ({
      ...message,
      sound: 'default',
      channelId: 'default',
      priority: 'high',
    }));
    const answers = z.array(answerSchema).parse(await this.post('send', body));
    if (answers.length !== messages.length) throw new Error('Push service: answers are missing');
    return answers;
  }

  /** What became of earlier messages, by their ticket. Some may still be missing. */
  async receipts(ids: string[]): Promise<Map<string, PushAnswer>> {
    if (this.provider !== 'expo' || ids.length === 0) return new Map();
    const answers = z
      .record(z.string(), answerSchema)
      .parse(await this.post('getReceipts', { ids }));
    return new Map(Object.entries(answers));
  }

  private async post(path: string, body: object): Promise<unknown> {
    const response = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.accessToken && { Authorization: `Bearer ${this.accessToken}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return ((await response.json()) as { data?: unknown }).data;
    const problem = `Push service answered ${response.status}: ${(await response.text()).slice(0, 500)}`;
    throw response.status < 500 && response.status !== 429
      ? new PushRefused(problem)
      : new Error(problem);
  }
}
