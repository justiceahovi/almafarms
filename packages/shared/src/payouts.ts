import { z } from 'zod';
import type { InvestorSummary } from './funding.js';
import { today } from './funding.js';
import { pesewasSchema } from './money.js';

/** 1250 becomes "12.5%". */
export const formatRate = (basisPoints: number): string => `${basisPoints / 100}%`;

/** "12.5" or "12.5%" becomes 1250. NaN when it is not a percentage with at most 2 decimals. */
export function parseRate(text: string): number {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?%?$/.exec(text.replace(/\s/g, ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
}

/** A fixed return for the whole cycle, rounded to the nearest pesewa. The API stores the result. */
export const earningsOn = (amountPesewas: number, basisPoints: number): number =>
  Number((BigInt(amountPesewas) * BigInt(basisPoints) + 5_000n) / 10_000n);

export const returnsVisibleSchema = z.object({ visible: z.boolean() });

export const MOMO_NETWORKS = ['MTN MoMo', 'Telecel Cash', 'AT Money'] as const;

const digits = z.string().transform((value) => value.replace(/[\s-]/g, ''));
const accountName = z
  .string()
  .trim()
  .min(3, 'Enter the name on the account')
  .max(120, 'Use at most 120 characters');

/** Where an investor wants to be paid. */
export const payoutAccountSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('momo'),
    provider: z.enum(MOMO_NETWORKS, 'Choose a network'),
    accountName,
    number: digits
      .pipe(
        z.string().regex(/^(0|\+?233)[25]\d{8}$/, 'Enter a Ghana mobile number, like 024 123 4567'),
      )
      .transform((value) => value.replace(/^\+?233/, '0')),
  }),
  z.object({
    type: z.literal('bank'),
    provider: z.string().trim().min(2, 'Enter the bank').max(80, 'Use at most 80 characters'),
    accountName,
    number: digits.pipe(z.string().regex(/^\d{6,20}$/, 'Enter the account number, digits only')),
  }),
]);
export type PayoutAccountInput = z.output<typeof payoutAccountSchema>;

export type PayoutAccountStatus = 'pending' | 'verified' | 'rejected' | 'replaced';

export interface PayoutAccount {
  id: string;
  type: 'momo' | 'bank';
  provider: string;
  accountName: string;
  number: string;
  status: PayoutAccountStatus;
  /** Why it was not accepted. */
  reason: string | null;
  createdAt: string;
}

/** Only the last digits, for places where the whole number is not needed. */
export const maskedAccount = ({ provider, number }: Pick<PayoutAccount, 'provider' | 'number'>) =>
  `${provider} ending in ${number.slice(-4)}`;

export const payoutNumber = (number: number): string => `PAY-${String(number).padStart(5, '0')}`;

export const PAYOUT_STATUSES = ['recorded', 'approved', 'rejected'] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** What an investor sees about being paid. */
export interface MyPayouts {
  /** False until the identity check is approved. */
  canAdd: boolean;
  /** Where payments go now. */
  account: PayoutAccount | null;
  /** A newer one that is being checked or was refused. */
  next: PayoutAccount | null;
  /** Newest first. */
  payouts: {
    id: string;
    number: number;
    amountPesewas: number;
    paidOn: string;
    status: 'recorded' | 'approved';
    account: string;
    reference: string;
  }[];
  /** What each cycle that ended brought. Newest first. */
  statements: {
    id: string;
    cycleName: string;
    at: string;
    capitalPesewas: number;
    earningsPesewas: number;
    lines: {
      investmentId: string;
      number: number;
      planName: string;
      capitalPesewas: number;
      rateBasisPoints: number;
      earningsPesewas: number;
    }[];
  }[];
}

export const recordPayoutSchema = z.object({
  investorId: z.uuid(),
  /** The account on the screen, so a change in between cannot go unnoticed. */
  accountId: z.uuid(),
  amountPesewas: pesewasSchema.min(1, 'Enter an amount'),
  paidOn: z.iso
    .date('Choose a date')
    .refine((value) => value <= today(), 'This date is in the future')
    .refine((value) => value >= '2020-01-01', 'Check the year'),
  reference: z
    .string()
    .transform((value) => value.toUpperCase().replace(/\s/g, ''))
    .pipe(z.string().min(3, 'Enter the reference').max(60, 'Use at most 60 characters')),
});
export const payoutQuerySchema = z.object({
  status: z.enum(PAYOUT_STATUSES).default('recorded'),
  after: z.uuid().optional(),
});
export const dueQuerySchema = z.object({ after: z.uuid().optional() });

export interface PayoutWaiting {
  payouts: number;
  accounts: number;
}

/** Someone with money in their balance. */
export interface DueInvestor {
  investor: InvestorSummary;
  balancePesewas: number;
  account: PayoutAccount | null;
}
export interface DuePage {
  items: DueInvestor[];
  next: string | null;
  total: { pesewas: number; investors: number };
  waiting: PayoutWaiting;
}

export interface PayoutItem {
  id: string;
  number: number;
  investor: InvestorSummary;
  account: PayoutAccount;
  amountPesewas: number;
  paidOn: string;
  reference: string;
  status: PayoutStatus;
  recordedBy: string;
  recordedAt: string;
  /** False for the person who recorded it. */
  canApprove: boolean;
}
export interface PayoutPage {
  items: PayoutItem[];
  next: string | null;
  waiting: PayoutWaiting;
}
export interface PayoutDetail extends PayoutItem {
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
  /** What is left in the balance, with this payment already taken off. */
  balancePesewas: number;
}

/** An account that waits for staff. */
export interface AccountToCheck extends PayoutAccount {
  investor: InvestorSummary;
  /** Where payments go until this one is approved. */
  current: PayoutAccount | null;
}

export type EarningRunStatus = 'calculated' | 'approved' | 'rejected';

/** One version of a plan inside a cycle that can be settled. */
export interface PlanToSettle {
  planVersionId: string;
  planName: string;
  version: number;
  investments: number;
  amountPesewas: number;
  /** Signed with the plan. Null when the plan had no rate yet, so Finance enters it. */
  returnBasisPoints: number | null;
}
export interface EarningsOverview {
  /** Closed cycles that still have to be settled. */
  ready: { cycleId: string; cycleName: string; cancelling: number; plans: PlanToSettle[] }[];
  /** Newest first. */
  runs: EarningRunItem[];
}

export const rateSchema = z
  .int('Enter a percentage, such as 12.5')
  .min(1, 'Enter a percentage above 0')
  .max(10_000, 'Check the percentage');
export const calculateEarningsSchema = z.object({
  cycleId: z.uuid(),
  /** Exactly the plan versions that were signed without a rate. */
  rates: z.array(z.object({ planVersionId: z.uuid(), returnBasisPoints: rateSchema })).max(200),
});

export interface EarningRunItem {
  id: string;
  cycleName: string;
  status: EarningRunStatus;
  investments: number;
  investors: number;
  capitalPesewas: number;
  earningsPesewas: number;
  calculatedBy: string;
  calculatedAt: string;
}
export interface EarningRunDetail extends EarningRunItem {
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
  canApprove: boolean;
  plans: {
    planName: string;
    version: number;
    rateBasisPoints: number;
    /** False when Finance entered the rate for this calculation. */
    rateSigned: boolean;
    investments: number;
    capitalPesewas: number;
    earningsPesewas: number;
  }[];
  lines: {
    investmentId: string;
    number: number;
    investorName: string;
    planName: string;
    capitalPesewas: number;
    rateBasisPoints: number;
    earningsPesewas: number;
  }[];
  /** Lines are shown up to a limit. */
  moreLines: number;
}
