import type { InvestmentItem } from '@almafarms/shared';

export const statusOf = ({
  status,
  cancelling,
}: Pick<InvestmentItem, 'status' | 'cancelling'>): { label: string; tone: string } => {
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'bad' };
  if (status === 'matured') return { label: 'Ended, paid back', tone: '' };
  return cancelling
    ? { label: 'Active, cancellation asked', tone: 'warn' }
    : { label: 'Active', tone: '' };
};
