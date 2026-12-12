import type { TicketStatus } from '@almafarms/shared';
import type { Tone } from './kyc';

export const TICKET_TEXT: Record<TicketStatus, { label: string; tone: Tone }> = {
  open: { label: 'Waiting for us', tone: 'warn' },
  answered: { label: 'Answered', tone: 'good' },
  closed: { label: 'Closed', tone: 'good' },
};
