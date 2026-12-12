import type { KycResult, KycStatus } from '@almafarms/shared';

export const STATUS: Record<KycStatus, { label: string; tone: string }> = {
  pending: { label: 'Waiting for review', tone: 'warn' },
  approved: { label: 'Approved', tone: '' },
  more_info: { label: 'More information asked', tone: 'warn' },
  rejected: { label: 'Rejected', tone: 'bad' },
};

export const RESULT: Record<KycResult, { label: string; tone: string }> = {
  waiting: { label: 'No result yet', tone: 'warn' },
  passed: { label: 'Passed', tone: '' },
  failed: { label: 'Failed', tone: 'bad' },
};
