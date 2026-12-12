import { z } from 'zod';

export const NOTIFICATION_KINDS = [
  'kyc_approved',
  'kyc_rejected',
  'kyc_more_info',
  'deposit_credited',
  'receipt_not_used',
  'investment_made',
  'investment_cancelled',
  'report_published',
  'support_reply',
  'balance_waiting',
  'cycle_closing',
  'earnings_paid',
  'payout_sent',
  'payout_account_added',
  'payout_account_verified',
  'payout_account_rejected',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export interface Notification {
  id: string;
  kind: NotificationKind;
  /** The report or support question it is about. */
  subjectId: string | null;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}
export interface NotificationList {
  items: Notification[];
  unread: number;
}

/** Sent along with a push message, so a tap opens the right screen. */
export type PushData = Pick<Notification, 'kind' | 'subjectId'>;

export const pushTokenSchema = z.object({
  token: z.string().regex(/^Expo(nent)?PushToken\[[\w-]{10,200}\]$/, 'Not a push token'),
});
