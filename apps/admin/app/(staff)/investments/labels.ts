import type { InvestmentItem } from '@almafarms/shared';

export const statusOf = ({
  status,
  cancelling,
}: Pick<InvestmentItem, 'status' | 'cancelling'>): { label: string; tone: string } => {
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'bad' };
  return cancelling
    ? { label: 'Active, cancellation asked', tone: 'warn' }
    : { label: 'Active', tone: '' };
};
