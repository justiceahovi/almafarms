import { expect, it } from 'vitest';
import { balanceLine } from './balance';

const now = Date.parse('2026-12-12T12:00:00Z');
const history = [
  { at: '2026-06-20T12:00:00Z', balancePesewas: 1_000 },
  { at: '2026-12-02T12:00:00Z', balancePesewas: 4_000 },
];

it('counts only what changed inside the range', () => {
  expect(balanceLine(history, '1M', now).changePesewas).toBe(3_000);
  expect(balanceLine(history, '6M', now).changePesewas).toBe(4_000);
  expect(balanceLine(history, 'ALL', now).changePesewas).toBe(4_000);
});

it('stays level until money moves and ends at the balance now', () => {
  const { points } = balanceLine(history, '1M', now);
  expect(points.map(({ y }) => y)).toEqual([0.25, 0.25, 1, 1]);
  expect(points[1]?.x).toBe(points[2]?.x);
  expect(points.at(-1)).toEqual({ x: 1, y: 1 });
});

it('draws a flat line without money, and copes with a phone clock that is behind', () => {
  expect(balanceLine([], 'ALL', now).points).toEqual([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ]);
  const early = [{ at: '2026-12-12T12:00:05Z', balancePesewas: 100 }];
  for (const { x } of balanceLine(early, '1M', now).points) expect(x).toBeLessThanOrEqual(1);
});
