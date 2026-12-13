import { z } from 'zod';

const words = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Use at most ${max} characters`);
const amountSchema = z
  .number('Enter an amount')
  .int('Enter an amount')
  .min(1, 'Enter an amount')
  .max(1_000_000_000_00, 'Check the amount');
const dateSchema = z.iso.date('Choose a date');

/** Today in Ghana, which is on UTC all year, as YYYY-MM-DD. */
export const today = (now = new Date()): string => now.toISOString().slice(0, 10);

export const CYCLE_STATUSES = ['draft', 'open', 'closed', 'settled'] as const;
export type CycleStatus = (typeof CYCLE_STATUSES)[number];

export const cycleSchema = z
  .object({
    name: words(2, 80, 'Enter a name'),
    /** The first and last day on which people can invest. */
    opensOn: dateSchema,
    closesOn: dateSchema,
    targetPesewas: amountSchema,
    /** When the cycle is expected to end and investors are paid. Earnings build up until then. */
    endsOn: dateSchema.nullable().default(null),
  })
  .refine(({ opensOn, closesOn }) => closesOn > opensOn, {
    path: ['closesOn'],
    message: 'Choose a closing date after the opening date',
  })
  .refine(({ closesOn, endsOn }) => endsOn === null || endsOn > closesOn, {
    path: ['endsOn'],
    message: 'Choose an end date after the last day to invest',
  });
export const cycleStatusSchema = z.object({ status: z.enum(['open', 'closed']) });

export interface Cycle {
  id: string;
  name: string;
  opensOn: string;
  closesOn: string;
  /** Expected end. Null until a super admin sets it. */
  endsOn: string | null;
  targetPesewas: number;
  status: CycleStatus;
}

/** Opened by staff, and today is inside its dates. */
export const acceptsInvestments = (
  cycle: Pick<Cycle, 'status' | 'opensOn' | 'closesOn'>,
  day = today(),
): boolean => cycle.status === 'open' && cycle.opensOn <= day && day <= cycle.closesOn;

export const planVersionSchema = z.object({
  name: words(2, 50, 'Enter a name'),
  amountPesewas: amountSchema,
  terms: words(10, 50_000, 'Enter the terms'),
  riskNotice: words(10, 5_000, 'Enter the risk notice'),
  /** For the whole cycle, in hundredths of a percent. Null while the board has not decided. */
  returnBasisPoints: z
    .int('Enter a percentage, such as 12.5')
    .min(1, 'Enter a percentage above 0')
    .max(10_000, 'Check the percentage')
    .nullable(),
  /** The version this edit started from, so two people cannot overwrite each other. */
  basedOn: z.number().int().positive(),
});
export const planActiveSchema = z.object({ active: z.boolean() });

export interface Plan {
  id: string;
  active: boolean;
  version: number;
  versionId: string;
  name: string;
  amountPesewas: number;
  terms: string;
  riskNotice: string;
  returnBasisPoints: number | null;
  updatedAt: string;
  updatedBy: string | null;
}

/** Where investors send their money. */
export const bankAccountSchema = z.object({
  bankName: words(2, 80, 'Enter the bank'),
  branch: z.string().trim().max(80, 'Use at most 80 characters'),
  accountName: words(2, 120, 'Enter the account name'),
  accountNumber: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^\d{6,20}$/, 'Enter the account number, digits only')),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

export const DEPOSIT_STATUSES = ['recorded', 'unmatched', 'confirmed', 'rejected'] as const;
export const depositStatusSchema = z.enum(DEPOSIT_STATUSES);
export type DepositStatus = z.infer<typeof depositStatusSchema>;

export const recordDepositSchema = z.object({
  /** Left out when nobody knows yet whose money it is. */
  investorId: z.uuid().nullable(),
  amountPesewas: amountSchema,
  paidOn: dateSchema
    .refine((value) => value <= today(), 'This date is in the future')
    .refine((value) => value >= '2020-01-01', 'Check the year'),
  payerName: words(2, 120, 'Enter the name on the bank statement'),
  /** The same payment typed in another way must still be recognised. */
  bankReference: z
    .string()
    .transform((value) => value.toUpperCase().replace(/\s/g, ''))
    .pipe(z.string().min(3, 'Enter the bank’s reference').max(60, 'Use at most 60 characters')),
  receiptId: z.uuid().nullable(),
});
export const matchDepositSchema = z.object({ investorId: z.uuid('Choose an investor') });
export const confirmDepositSchema = z.object({
  note: z.string().trim().max(500, 'Use at most 500 characters').default(''),
});
export const refuseSchema = z.object({ reason: words(5, 500, 'Say why') });
export const depositQuerySchema = z.object({
  status: depositStatusSchema.default('recorded'),
  after: z.uuid().optional(),
});
export const investorSearchSchema = z.object({
  q: words(2, 100, 'Type at least 2 characters'),
});

export const depositNumber = (number: number): string => `DEP-${String(number).padStart(5, '0')}`;

/** An investor as Finance sees them. */
export interface InvestorSummary {
  id: string;
  fullName: string;
  phone: string | null;
  depositReference: string;
}

export interface DepositItem {
  id: string;
  number: number;
  investor: InvestorSummary | null;
  amountPesewas: number;
  paidOn: string;
  payerName: string;
  bankReference: string;
  status: DepositStatus;
  recordedBy: string;
  recordedAt: string;
  /** False for the people who recorded or matched it. */
  canConfirm: boolean;
}
export interface DepositPage {
  items: DepositItem[];
  next: string | null;
  /** How many wait for someone to act. */
  waiting: { recorded: number; unmatched: number; receipts: number };
}
export interface StaffFile {
  id: string;
  contentType: string;
  /** Works for 5 minutes, for this staff member only. */
  link: string;
}
export interface DepositDetail extends DepositItem {
  receipt: StaffFile | null;
  matchedBy: string | null;
  matchedAt: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
  /** The investor's balance now. */
  balancePesewas: number | null;
}
/** A receipt from an investor that belongs to no deposit yet. */
export interface WaitingReceipt extends StaffFile {
  investor: InvestorSummary;
  uploadedAt: string;
}

export interface Funding {
  /** Null until the identity check is approved. */
  depositReference: string | null;
  /** Null until the company has chosen its account, or while there is no reference. */
  bankAccount: BankAccount | null;
  /** Not invested yet. */
  balancePesewas: number;
  investedPesewas: number;
  /** Recorded by one person and waiting for the second. Not spendable. */
  arrivingPesewas: number;
  /** Newest first. */
  deposits: {
    id: string;
    amountPesewas: number;
    paidOn: string;
    status: 'recorded' | 'confirmed';
  }[];
  /** Receipts our team has not matched yet. Newest first. */
  receipts: { id: string; uploadedAt: string }[];
  /** Balance and investments together, after each time money came in. Oldest first. */
  history: { at: string; totalPesewas: number }[];
  cycle: Pick<Cycle, 'name' | 'opensOn' | 'closesOn'> | null;
}
