import type { Funding } from '@almafarms/shared';

export const RANGES = { '1M': 30, '3M': 91, '6M': 182, ALL: null } as const;
export type Range = keyof typeof RANGES;

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface BalanceLine {
  /** From the left edge (0) to now (1), and from nothing (0) to the highest balance (1). */
  points: { x: number; y: number }[];
  /** How much the balance changed inside the range. */
  changePesewas: number;
}

/** A balance stays level until money moves, so the line is made of steps. */
export function balanceLine(history: Funding['history'], range: Range, now: number): BalanceLine {
  const moves = history.map(({ at, balancePesewas }) => ({
    time: Date.parse(at),
    balance: balancePesewas,
  }));
  const days = RANGES[range];
  // For everything, start a day before the first money so that its step can be seen.
  const start = days === null ? (moves[0]?.time ?? now) - DAY_MS : now - days * DAY_MS;
  const before = moves.filter(({ time }) => time < start).at(-1)?.balance ?? 0;
  const inside = moves.filter(({ time }) => time >= start);
  const highest = Math.max(before, ...inside.map(({ balance }) => balance), 1);

  const points = [{ x: 0, y: before / highest }];
  let level = before;
  for (const { time, balance } of inside) {
    // The phone's clock can be a little behind the server's.
    const x = Math.min((time - start) / (now - start), 1);
    points.push({ x, y: level / highest }, { x, y: balance / highest });
    level = balance;
  }
  points.push({ x: 1, y: level / highest });
  return { points, changePesewas: level - before };
}
