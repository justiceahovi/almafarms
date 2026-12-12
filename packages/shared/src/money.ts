import { z } from 'zod';

/** Money is always whole pesewas (GHS 1 = 100 pesewas), never a float. */
export const pesewasSchema = z.int().nonnegative();

export function ghsToPesewas(ghs: number): number {
  const pesewas = Math.round(ghs * 100);
  if (!Number.isSafeInteger(pesewas) || Math.abs(pesewas - ghs * 100) > 1e-6) {
    throw new RangeError(`Not a valid GHS amount: ${ghs}`);
  }
  return pesewas;
}

/** 5000050 becomes "GHS 50,000.50". Written by hand because Intl varies between phone engines. */
export function formatGhs(pesewas: number): string {
  if (!Number.isSafeInteger(pesewas)) {
    throw new RangeError(`Not a whole number of pesewas: ${pesewas}`);
  }
  const abs = Math.abs(pesewas);
  const whole = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  const fraction = String(abs % 100).padStart(2, '0');
  return `${pesewas < 0 ? '-' : ''}GHS ${whole}.${fraction}`;
}
