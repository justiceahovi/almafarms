import type { DepositStatus } from '@almafarms/shared';

export const STATUS: Record<DepositStatus, { label: string; tone: string }> = {
  recorded: { label: 'Awaiting second check', tone: 'warn' },
  unmatched: { label: 'Unmatched', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: '' },
  rejected: { label: 'Rejected', tone: 'bad' },
};
