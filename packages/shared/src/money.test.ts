import { describe, expect, it } from 'vitest';
import { formatGhs, ghsToPesewas } from './money.js';

describe('ghsToPesewas', () => {
  it('converts whole and fractional amounts exactly', () => {
    expect(ghsToPesewas(10_000)).toBe(1_000_000);
    expect(ghsToPesewas(19.99)).toBe(1999);
  });

  it('refuses amounts smaller than a pesewa', () => {
    expect(() => ghsToPesewas(1.005)).toThrow(RangeError);
    expect(() => ghsToPesewas(Number.NaN)).toThrow(RangeError);
  });
});

describe('formatGhs', () => {
  it('groups thousands and keeps two decimals', () => {
    expect(formatGhs(630_000_000)).toBe('GHS 6,300,000.00');
    expect(formatGhs(5_000_050)).toBe('GHS 50,000.50');
    expect(formatGhs(5)).toBe('GHS 0.05');
    expect(formatGhs(-100_000)).toBe('-GHS 1,000.00');
  });

  it('refuses fractions of a pesewa', () => {
    expect(() => formatGhs(1.5)).toThrow(RangeError);
  });
});
