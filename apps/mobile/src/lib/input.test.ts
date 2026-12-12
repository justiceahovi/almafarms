import { expect, it } from 'vitest';
import { formatDateInput, fromIsoDate, parsePesewas, pesewasInput, toIsoDate } from './input';

it('turns a typed date into the one the server wants, and back', () => {
  expect(['2', '280', '28021990', '28/02/1990'].map(formatDateInput)).toEqual([
    '2',
    '28/0',
    '28/02/1990',
    '28/02/1990',
  ]);
  expect(toIsoDate('28/02/1990')).toBe('1990-02-28');
  expect(toIsoDate('28/02')).toBe('28/02');
  expect(fromIsoDate('1990-02-28')).toBe('28/02/1990');
  expect(fromIsoDate(null)).toBe('');
});

it('reads amounts without rounding', () => {
  expect(parsePesewas('12,000')).toBe(1_200_000);
  expect(parsePesewas('0.1')).toBe(10);
  expect(parsePesewas('19.99')).toBe(1999);
  expect(parsePesewas('1.999')).toBeNaN();
  expect(parsePesewas('-5')).toBeNaN();
  expect(parsePesewas('')).toBeNaN();
  expect(pesewasInput(1_200_050)).toBe('12000.50');
  expect(pesewasInput(1_200_000)).toBe('12000');
});
