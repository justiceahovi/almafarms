import type { Investment, InvestmentLimits } from '@almafarms/shared';
import { expect, it } from 'vitest';
import {
  byCycle,
  earningsToday,
  heldPlans,
  orderTotal,
  planFit,
  returnText,
  totalInvested,
} from './invest';

const investment = (change: Partial<Investment>): Investment => ({
  id: 'one',
  number: 1,
  planId: 'starter',
  planName: 'Starter',
  cycleName: 'Cycle 2',
  amountPesewas: 1_000,
  status: 'active',
  signedAt: '2026-12-12T12:00:00Z',
  growth: null,
  ...change,
});
const investments = [
  investment({}),
  investment({ cycleName: 'Cycle 1' }),
  investment({ planId: 'growth', planName: 'Growth', amountPesewas: 2_500 }),
  investment({ status: 'cancelled', amountPesewas: 9_000 }),
  investment({ status: 'matured', cycleName: 'Cycle 1', amountPesewas: 7_000 }),
];

it('adds up what is active, and nothing that was cancelled or has ended', () => {
  expect(totalInvested(investments)).toBe(4_500);
  expect(heldPlans(investments)).toMatchObject([
    { planName: 'Growth', count: 1, amountPesewas: 2_500 },
    { planName: 'Starter', count: 2, amountPesewas: 2_000 },
  ]);
  expect(byCycle(investments).map(([name, items]) => [name, items.length])).toEqual([
    ['Cycle 2', 3],
    ['Cycle 1', 2],
  ]);
});

it('adds up an order with the same plan more than once', () => {
  const plans = [
    { id: 'starter', version: 1, name: 'Starter', amountPesewas: 1_000, returnBasisPoints: null },
    { id: 'growth', version: 1, name: 'Growth', amountPesewas: 2_500, returnBasisPoints: null },
  ];
  expect(orderTotal(plans, { starter: 2, growth: 1 })).toBe(4_500);
  expect(orderTotal(plans, {})).toBe(0);
});

it('adds up what all running investments earn, and nothing for the others', () => {
  const growth = { rateBasisPoints: 1_000, startsOn: '2026-12-01', endsOn: '2026-12-10' };
  const running = [
    investment({ amountPesewas: 100_000, growth }),
    investment({ amountPesewas: 50_000, growth: { ...growth, endsOn: '2026-12-05' } }),
    investment({}),
  ];
  expect(earningsToday(running, '2026-12-03')).toEqual({
    count: 2,
    earnedPesewas: 3_000 + 3_000,
    todayPesewas: 1_000 + 1_000,
    totalPesewas: 15_000,
    endsOn: '2026-12-10',
  });
  expect(earningsToday([investment({})], '2026-12-03')).toBeNull();
});

it('says nothing about a return that is not shown', () => {
  expect(returnText({ returnBasisPoints: null })).toBeNull();
  expect(returnText({ returnBasisPoints: 1_250 })).toBe('12.5% return for the whole cycle');
});

it('says how often a plan fits, held back by the tightest limit', () => {
  const limits: InvestmentLimits = {
    balancePesewas: 5_000,
    cap: { pesewas: 10_000, leftPesewas: 10_000 },
    income: null,
    cycleLeftPesewas: 100_000,
  };
  expect(planFit(limits, 1_000)).toBe('Your balance covers 5');
  expect(planFit({ ...limits, cap: { pesewas: 10_000, leftPesewas: 1_500 } }, 1_000)).toBe(
    'You can still buy 1',
  );
  expect(planFit(limits, 6_000)).toBe('You need GHS 10.00 more in your balance.');
  expect(planFit(null, 1_000)).toBeNull();
});
