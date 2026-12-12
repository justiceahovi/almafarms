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

/** "12,000.50" becomes 1200050. NaN when it is not an amount. */
export function parsePesewas(text: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.replace(/[,\s]/g, ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
}

/** 1200050 becomes "12000.50", and whole cedis lose the ".00". */
export const pesewasInput = (pesewas: number | null): string =>
  pesewas === null ? '' : (pesewas / 100).toFixed(2).replace(/\.00$/, '');
