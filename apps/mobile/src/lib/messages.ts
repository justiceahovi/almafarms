import type { IconName } from '@/components/icon';
import type { NotificationKind, PushData } from '@almafarms/shared';
import type { Href } from 'expo-router';

/** Where a tap on a message goes. The same for the list in the app and the one on the phone. */
export function screenFor({ kind, subjectId }: PushData): Href {
  switch (kind) {
    case 'kyc_rejected':
    case 'kyc_more_info':
      return '/verify';
    case 'kyc_approved':
    case 'receipt_not_used':
      return '/deposit';
    case 'deposit_credited':
      return '/activity';
    case 'investment_made':
    case 'investment_cancelled':
      return '/portfolio';
    case 'earnings_paid':
    case 'payout_sent':
      return '/payouts';
    case 'payout_account_added':
    case 'payout_account_verified':
    case 'payout_account_rejected':
      return '/payout-account';
    case 'balance_waiting':
    case 'cycle_closing':
      return '/discover';
    case 'report_published':
      return subjectId ? { pathname: '/report/[id]', params: { id: subjectId } } : '/reports';
    case 'support_reply':
      return subjectId ? { pathname: '/support/[id]', params: { id: subjectId } } : '/support';
    default:
      // From a newer server than this app knows.
      return '/notifications';
  }
}

export const MESSAGE_ICONS: Record<NotificationKind, IconName> = {
  kyc_approved: 'profile',
  kyc_rejected: 'profile',
  kyc_more_info: 'profile',
  deposit_credited: 'bank',
  receipt_not_used: 'file',
  investment_made: 'leaf',
  investment_cancelled: 'leaf',
  earnings_paid: 'leaf',
  payout_sent: 'bank',
  payout_account_added: 'bank',
  payout_account_verified: 'bank',
  payout_account_rejected: 'bank',
  balance_waiting: 'activity',
  cycle_closing: 'activity',
  report_published: 'file',
  support_reply: 'help',
};
