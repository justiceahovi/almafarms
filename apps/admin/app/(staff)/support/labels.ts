import type { TicketStatus } from '@almafarms/shared';

export const STATUS: Record<TicketStatus, { label: string; tone: string }> = {
  open: { label: 'Waiting for us', tone: 'warn' },
  answered: { label: 'Answered', tone: '' },
  closed: { label: 'Closed', tone: '' },
};
