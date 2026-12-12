import { z } from 'zod';

export const TICKET_KINDS = ['question', 'complaint'] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];
export const TICKET_KIND_LABELS: Record<TicketKind, string> = {
  question: 'Question',
  complaint: 'Complaint',
};

/** `open` waits for our team, `answered` has our team's answer. */
export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

const messageSchema = z
  .string()
  .trim()
  .min(2, 'Write your message')
  .max(5_000, 'Use at most 5,000 characters');

export const newTicketSchema = z.object({
  kind: z.enum(TICKET_KINDS, 'Choose one'),
  subject: z.string().trim().min(3, 'Say what it is about').max(120, 'Use at most 120 characters'),
  body: messageSchema,
});
export const ticketMessageSchema = z.object({ body: messageSchema });

/** The newest message on the screen. Refused when the investor has written again since. */
const seenSchema = z.object({ seen: z.uuid() });
export const closeTicketSchema = seenSchema;
export const answerTicketSchema = seenSchema.extend({
  body: messageSchema,
  close: z.boolean().default(false),
});

export const ticketQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).default('open'),
  kind: z.enum(TICKET_KINDS).optional(),
  after: z.uuid().optional(),
});
export type TicketQuery = z.infer<typeof ticketQuerySchema>;

export const ticketNumber = (number: number): string => `SUP-${String(number).padStart(5, '0')}`;

export interface Ticket {
  id: string;
  number: number;
  kind: TicketKind;
  subject: string;
  status: TicketStatus;
  createdAt: string;
  /** Since when it has had this status. */
  statusAt: string;
}
export interface TicketMessage {
  id: string;
  fromStaff: boolean;
  body: string;
  at: string;
}
export interface TicketDetail extends Ticket {
  /** Oldest first. */
  messages: TicketMessage[];
}

export interface InvestorTicket extends Ticket {
  investor: {
    fullName: string;
    phone: string | null;
    email: string;
    depositReference: string | null;
  };
}
export interface InvestorTicketPage {
  items: InvestorTicket[];
  next: string | null;
  /** How many wait for our team. */
  open: number;
}
export interface InvestorTicketDetail extends InvestorTicket {
  messages: (TicketMessage & { author: string })[];
}
