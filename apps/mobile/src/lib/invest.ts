import type {
  Investing,
  Investment,
  InvestmentLimits,
  OfferedPlan,
  PlanTerms,
} from '@almafarms/shared';
import { formatRate, growthOn, limitProblem, personalRoom, today } from '@almafarms/shared';

/** How many of each plan, by its id. */
export type Counts = Record<string, number>;

export const orderTotal = (plans: OfferedPlan[], counts: Counts): number =>
  plans.reduce((sum, { id, amountPesewas }) => sum + amountPesewas * (counts[id] ?? 0), 0);

/** What is sent: each plan in the version that was on the screen. */
export const orderItems = (plans: PlanTerms[], counts: Counts) =>
  plans.map(({ id, version }) => ({ planId: id, version, count: counts[id] ?? 0 }));

/** Null while the company does not show returns. */
export const returnText = ({ returnBasisPoints }: Pick<OfferedPlan, 'returnBasisPoints'>) =>
  returnBasisPoints === null ? null : `${formatRate(returnBasisPoints)} return for the whole cycle`;

/** One line about what this person can do with a plan now. */
export function planFit(limits: InvestmentLimits | null, amountPesewas: number): string | null {
  if (!limits) return null;
  const problem = limitProblem(limits, amountPesewas);
  if (problem) return problem.message;
  const room = Math.min(limits.balancePesewas, personalRoom(limits), limits.cycleLeftPesewas);
  const times = Math.floor(room / amountPesewas);
  // A limit below the balance is worth telling apart, or the number looks wrong.
  const verb = room === limits.balancePesewas ? 'Your balance covers' : 'You can still buy';
  return `${verb} ${times}`;
}

/** By hand, because not every phone's JavaScript engine has Map.groupBy. */
function groupBy(investments: Investment[], key: 'planId' | 'cycleName') {
  const groups = new Map<string, Investment[]>();
  for (const item of investments) groups.set(item[key], [...(groups.get(item[key]) ?? []), item]);
  return [...groups];
}

const sumOf = (investments: Investment[]) =>
  investments.reduce((sum, { amountPesewas }) => sum + amountPesewas, 0);

const active = (investments: Investment[]) =>
  investments.filter(({ status }) => status === 'active');

export const totalInvested = (investments: Investment[]): number => sumOf(active(investments));

/** The plans someone is in now, largest amount first. */
export function heldPlans(investments: Investment[]) {
  return groupBy(active(investments), 'planId')
    .map(([planId, held]) => ({
      planId,
      planName: held[0]?.planName ?? '',
      unitPesewas: held[0]?.amountPesewas ?? 0,
      count: held.length,
      amountPesewas: sumOf(held),
    }))
    .sort((a, b) => b.amountPesewas - a.amountPesewas);
}

/** Investments under the cycle they were made in, newest cycle first. */
export const byCycle = (investments: Investment[]): [string, Investment[]][] =>
  groupBy(investments, 'cycleName');

/** What all running investments have earned so far, and today. Null when none shows growth. */
export function earningsToday(investments: Investment[], day = today()) {
  const growing = investments.filter(({ growth }) => growth);
  if (growing.length === 0) return null;
  const sum = { count: growing.length, earnedPesewas: 0, todayPesewas: 0, totalPesewas: 0 };
  let endsOn = '';
  for (const { amountPesewas, growth } of growing) {
    if (!growth) continue;
    const now = growthOn(amountPesewas, growth, day);
    sum.earnedPesewas += now.earnedPesewas;
    sum.todayPesewas += now.todayPesewas;
    sum.totalPesewas += now.totalPesewas;
    if (growth.endsOn > endsOn) endsOn = growth.endsOn;
  }
  return { ...sum, endsOn };
}

/** How far the cycle is, as a whole percentage. Only 100 when it is really full. */
export const raisedPercent = ({ raisedPesewas, targetPesewas }: NonNullable<Investing['cycle']>) =>
  Math.floor((raisedPesewas / targetPesewas) * 100);
