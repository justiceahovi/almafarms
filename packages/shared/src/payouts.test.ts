import { describe, expect, it } from 'vitest';
import {
  earningsOn,
  formatRate,
  maskedAccount,
  parseRate,
  payoutAccountSchema,
} from './payouts.js';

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
