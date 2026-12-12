import { describe, expect, it } from 'vitest';
import { type InvestmentLimits, limitProblem, orderSchema, sameName } from './investing.js';

const limits: InvestmentLimits = {
  balancePesewas: 5_000_000,
  cap: { pesewas: 10_000_000, leftPesewas: 8_000_000 },
  income: { percent: 10, pesewas: 7_000_000, leftPesewas: 6_000_000 },
  cycleLeftPesewas: 5_500_000,
};

describe('limitProblem', () => {
  it('allows a total up to every limit', () => {
    expect(limitProblem(limits, 5_000_000)).toBeNull();
  });

  it('names the rule that is broken', () => {
    const code = (total: number, change: Partial<InvestmentLimits> = {}) =>
      limitProblem({ ...limits, ...change }, total)?.code;
    expect(code(8_000_001)).toBe('over_cap');
    expect(code(6_000_001)).toBe('over_income_limit');
    expect(code(6_000_001, { income: null })).toBe('cycle_full');
    expect(code(5_000_001)).toBe('balance_too_low');
  });
});

describe('orderSchema', () => {
  const planId = '01a26af8-4798-7655-8ed2-9324c83b4946';
  const order = (items: object[]) =>
    orderSchema.safeParse({ items, signedName: 'Ama Mensah' }).success;

  it('needs each plan once, and not too many at a time', () => {
    expect(order([{ planId, version: 1, count: 2 }])).toBe(true);
    expect(order([])).toBe(false);
    expect(order([{ planId, version: 1, count: 0 }])).toBe(false);
    expect(order([{ planId, version: 1, count: 21 }])).toBe(false);
    const twice = { planId, version: 1, count: 1 };
    expect(order([twice, twice])).toBe(false);
  });
});

describe('sameName', () => {
  it('ignores capitals and spaces, and nothing else', () => {
    expect(sameName(' ama  MENSAH', 'Ama Mensah')).toBe(true);
    expect(sameName('Ama Mensa', 'Ama Mensah')).toBe(false);
  });
});
