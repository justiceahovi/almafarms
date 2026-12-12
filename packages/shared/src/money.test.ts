import { describe, expect, it } from 'vitest';
import { formatGhs, ghsToPesewas, parsePesewas, pesewasInput } from './money.js';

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

it('reads typed amounts without rounding', () => {
  expect(parsePesewas('12,000')).toBe(1_200_000);
  expect(parsePesewas('0.1')).toBe(10);
  expect(parsePesewas('19.99')).toBe(1999);
  expect(parsePesewas('1.999')).toBeNaN();
  expect(parsePesewas('-5')).toBeNaN();
  expect(parsePesewas('')).toBeNaN();
  expect(pesewasInput(1_200_050)).toBe('12000.50');
  expect(pesewasInput(1_200_000)).toBe('12000');
});
