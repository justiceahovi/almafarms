import type { PayoutStatus } from '@almafarms/shared';

export const STATUS: Record<PayoutStatus, { label: string; tone: string }> = {
  recorded: { label: 'Awaiting second check', tone: 'warn' },
  approved: { label: 'Paid', tone: '' },
  rejected: { label: 'Rejected', tone: 'bad' },
};
