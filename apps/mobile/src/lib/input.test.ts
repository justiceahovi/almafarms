import { expect, it } from 'vitest';
import { formatDay, formatDateInput, fromIsoDate, toIsoDate } from './input';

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

it('writes days in words', () => {
  expect(formatDay('2026-12-01')).toBe('1 Dec 2026');
  expect(formatDay('2026-12-31T23:30:00.000Z')).toBe('31 Dec 2026');
});
