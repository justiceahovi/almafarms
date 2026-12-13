import { z } from 'zod';
import type { Cycle, InvestorSummary, StaffFile } from './funding.js';
import { formatGhs } from './money.js';
import { earningsOn } from './payouts.js';

/** A single order stays small enough to make its agreements while the person waits. */
export const MAX_INVESTMENTS_PER_ORDER = 20;

export const orderItemSchema = z.object({
  planId: z.uuid(),
  /** The version whose terms were on the screen. */
  version: z.number().int().positive(),
  count: z.number().int().min(1).max(MAX_INVESTMENTS_PER_ORDER),
});
export const orderSchema = z.object({
  items: z
    .array(orderItemSchema)
    .min(1, 'Choose at least one plan')
    .max(20)
    .refine((items) => new Set(items.map(({ planId }) => planId)).size === items.length)
    .refine(
      (items) => items.reduce((sum, { count }) => sum + count, 0) <= MAX_INVESTMENTS_PER_ORDER,
      `Choose at most ${MAX_INVESTMENTS_PER_ORDER} at a time`,
    ),
  signedName: z.string().trim().min(3, 'Type your full name').max(120, 'Type your full name'),
});
export type OrderItem = z.infer<typeof orderItemSchema>;

/** The same name, whatever the capitals and spaces. */
export const sameName = (one: string, other: string): boolean => {
  const plain = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  return plain(one) === plain(other);
};

export const investmentNumber = (number: number): string =>
  `INV-${String(number).padStart(5, '0')}`;

/** How much more can be invested under each rule. Null where a rule does not apply. */
export interface InvestmentLimits {
  balancePesewas: number;
  cap: { pesewas: number; leftPesewas: number };
  /** Retail investors only: a part of their income, counted over the last 12 months. */
  income: { percent: number; pesewas: number; leftPesewas: number } | null;
  cycleLeftPesewas: number;
}

/** How much this person may still invest in the cycle, whatever their balance is. */
export const personalRoom = ({ cap, income }: InvestmentLimits): number =>
  Math.min(cap.leftPesewas, income?.leftPesewas ?? Infinity);

/** Why a total cannot be invested, or null when it can. The app and the API both ask this. */
export function limitProblem(
  limits: InvestmentLimits,
  totalPesewas: number,
): { code: string; message: string } | null {
  const { balancePesewas, cap, income, cycleLeftPesewas } = limits;
  if (totalPesewas > cap.leftPesewas) {
    return {
      code: 'over_cap',
      message: `One person can invest ${formatGhs(cap.pesewas)} in a cycle. You have ${formatGhs(cap.leftPesewas)} left.`,
    };
  }
  if (income && totalPesewas > income.leftPesewas) {
    return {
      code: 'over_income_limit',
      message: `You can invest ${income.percent}% of your yearly income in 12 months, which is ${formatGhs(income.pesewas)}. You have ${formatGhs(income.leftPesewas)} left.`,
    };
  }
  if (totalPesewas > cycleLeftPesewas) {
    return {
      code: 'cycle_full',
      message: `Only ${formatGhs(cycleLeftPesewas)} can still be invested in this cycle.`,
    };
  }
  if (totalPesewas > balancePesewas) {
    return {
      code: 'balance_too_low',
      message: `You need ${formatGhs(totalPesewas - balancePesewas)} more in your balance.`,
    };
  }
  return null;
}

export const INVESTMENT_STATUSES = ['active', 'matured', 'cancelled'] as const;
export type InvestmentStatus = (typeof INVESTMENT_STATUSES)[number];

export interface OfferedPlan {
  id: string;
  version: number;
  name: string;
  amountPesewas: number;
  /** Null until staff show returns in the app, or while this plan has none. */
  returnBasisPoints: number | null;
}
/** A plan with everything that is signed. */
export interface PlanTerms extends OfferedPlan {
  terms: string;
  riskNotice: string;
}

export interface Investment {
  id: string;
  number: number;
  planId: string;
  planName: string;
  cycleName: string;
  amountPesewas: number;
  status: InvestmentStatus;
  signedAt: string;
  /** How the return builds up. Null while returns are hidden, or without a rate or an end date. */
  growth: Growth | null;
}

export interface Growth {
  rateBasisPoints: number;
  /** The day it was signed. */
  startsOn: string;
  /** The expected end of the cycle, when it is paid. */
  endsOn: string;
}

export interface GrowthToday {
  /** The whole return, reached on the last day. */
  totalPesewas: number;
  earnedPesewas: number;
  todayPesewas: number;
  /** Days counted so far, out of `days`. Both the first and the last day count. */
  day: number;
  days: number;
}

const dayNumber = (day: string): number => Math.round(Date.parse(day) / 86_400_000);

/**
 * The return builds up evenly, a little every day from signing to the end of the cycle. Rounded
 * down, so what is shown is never more than what is paid. Staff calculate the real payment.
 */
export function growthOn(amountPesewas: number, growth: Growth, day: string): GrowthToday {
  const totalPesewas = earningsOn(amountPesewas, growth.rateBasisPoints);
  const days = Math.max(dayNumber(growth.endsOn) - dayNumber(growth.startsOn) + 1, 1);
  const counted = (n: number) => Math.min(Math.max(n, 0), days);
  const earned = (n: number) => Number((BigInt(totalPesewas) * BigInt(counted(n))) / BigInt(days));
  const done = dayNumber(day) - dayNumber(growth.startsOn) + 1;
  return {
    totalPesewas,
    earnedPesewas: earned(done),
    todayPesewas: earned(done) - earned(done - 1),
    day: counted(done),
    days,
  };
}

export interface Investing {
  /** Null until the identity check is approved. The name to sign with. */
  fullName: string | null;
  cycle:
    | (Pick<Cycle, 'name' | 'opensOn' | 'closesOn' | 'targetPesewas'> & {
        raisedPesewas: number;
      })
    | null;
  plans: OfferedPlan[];
  /** Null while there is nothing to invest in, or the person is not approved. */
  limits: InvestmentLimits | null;
  /** Newest first. */
  investments: Investment[];
}

export const investmentQuerySchema = z.object({
  /** `cancelling` are the ones where a cancellation waits for a second person. */
  status: z.enum([...INVESTMENT_STATUSES, 'cancelling']).default('active'),
  planId: z.uuid().optional(),
  cycleId: z.uuid().optional(),
  /** Name, phone or deposit reference of the investor. */
  q: z.string().trim().min(2).max(100).optional(),
  after: z.uuid().optional(),
});
export type InvestmentQuery = z.infer<typeof investmentQuerySchema>;
export const decideCancellationSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(500, 'Use at most 500 characters').default(''),
});

export interface InvestmentItem extends Investment {
  investor: InvestorSummary;
  /** A cancellation waits for a second person. */
  cancelling: boolean;
}
export interface InvestmentPage {
  items: InvestmentItem[];
  next: string | null;
  /** Everything that matches, not only this page. */
  total: { count: number; amountPesewas: number };
  cancelling: number;
  /** To filter by. */
  plans: { id: string; name: string }[];
  cycles: { id: string; name: string }[];
}
export interface InvestmentDetail extends InvestmentItem {
  planVersion: number;
  signedName: string;
  agreement: StaffFile;
  balancePesewas: number;
  /** Newest first. */
  cancellations: {
    id: string;
    status: 'requested' | 'approved' | 'declined';
    reason: string;
    requestedBy: string;
    requestedAt: string;
    decidedBy: string | null;
    decidedAt: string | null;
    note: string | null;
    /** False for the person who asked. */
    canApprove: boolean;
  }[];
}

export interface Dashboard {
  /** The open cycle, or else the newest one that has been open. */
  cycle:
    | (Pick<Cycle, 'id' | 'name' | 'status' | 'opensOn' | 'closesOn' | 'targetPesewas'> & {
        raisedPesewas: number;
        investors: number;
        plans: {
          id: string;
          name: string;
          investors: number;
          investments: number;
          amountPesewas: number;
        }[];
      })
    | null;
  uninvested: { pesewas: number; investors: number };
  waiting: {
    kyc: number;
    deposits: number;
    unmatched: number;
    cancellations: number;
    payouts: number;
    payoutAccounts: number;
    earnings: number;
    tickets: number;
  };
}
