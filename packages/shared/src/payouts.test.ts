import { describe, expect, it } from 'vitest';
import {
  earningsOn,
  formatRate,
  maskedAccount,
  parseRate,
  payoutAccountSchema,
} from './payouts.js';
import { growthOn } from './investing.js';

describe('rates', () => {
  it('reads and writes percentages without rounding', () => {
    expect(parseRate('12.5')).toBe(1250);
    expect(parseRate(' 8 % ')).toBe(800);
    expect(parseRate('0.05')).toBe(5);
    expect(parseRate('12.345')).toBeNaN();
    expect(parseRate('-5')).toBeNaN();
    expect(parseRate('')).toBeNaN();
    expect([1250, 800, 1229].map(formatRate)).toEqual(['12.5%', '8%', '12.29%']);
  });

  it('rounds earnings to the nearest pesewa', () => {
    expect(earningsOn(1_000_000, 1250)).toBe(125_000);
    expect(earningsOn(333, 1000)).toBe(33);
    expect(earningsOn(335, 1000)).toBe(34);
    expect(earningsOn(100_000_000_000_00, 10_000)).toBe(100_000_000_000_00);
  });
});

describe('payout accounts', () => {
  const momo = { type: 'momo', provider: 'MTN MoMo', accountName: 'Ama Mensah' };
  it('keeps Mobile Money numbers the way people write them', () => {
    const number = (value: string) => {
      const { data } = payoutAccountSchema.safeParse({ ...momo, number: value });
      return data?.number;
    };
    expect(number('+233 24 123 4567')).toBe('0241234567');
    expect(number('024-123-4567')).toBe('0241234567');
    expect(number('0302123456')).toBeUndefined();
    expect(number('024123456')).toBeUndefined();
  });

  it('shows only the end of a number', () => {
    expect(maskedAccount({ provider: 'GCB Bank', number: '1234567890' })).toBe(
      'GCB Bank ending in 7890',
    );
  });
});

describe('daily growth', () => {
  const growth = { rateBasisPoints: 1_250, startsOn: '2026-12-01', endsOn: '2027-03-30' };
  const on = (day: string) => growthOn(1_000_000, growth, day);

  it('counts the first and the last day, and reaches the whole return on the last', () => {
    expect(on('2026-12-01')).toMatchObject({ day: 1, days: 120, earnedPesewas: 1_041 });
    expect(on('2027-03-30')).toMatchObject({ day: 120, earnedPesewas: 125_000 });
    expect(on('2027-03-30').todayPesewas).toBe(1_042);
  });

  it('earns nothing before it starts or after it ends', () => {
    expect(on('2026-11-30')).toMatchObject({ day: 0, earnedPesewas: 0, todayPesewas: 0 });
    expect(on('2027-06-01')).toMatchObject({ earnedPesewas: 125_000, todayPesewas: 0 });
  });

  it('never shows more than the sum of the days', () => {
    let sum = 0;
    for (let day = Date.parse('2026-12-01'); day <= Date.parse('2027-03-30'); day += 86_400_000) {
      sum += on(new Date(day).toISOString().slice(0, 10)).todayPesewas;
    }
    expect(sum).toBe(125_000);
  });
});
