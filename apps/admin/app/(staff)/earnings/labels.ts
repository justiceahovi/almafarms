import type { EarningRunStatus } from '@almafarms/shared';

export const STATUS: Record<EarningRunStatus, { label: string; tone: string }> = {
  calculated: { label: 'Awaiting second check', tone: 'warn' },
  approved: { label: 'Approved and credited', tone: '' },
  rejected: { label: 'Rejected', tone: 'bad' },
};
