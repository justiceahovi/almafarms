import { ghsToPesewas } from './money.js';

/** Starting values from SPEC.md. From Phase 3 the live values are in the database. */
export const DEFAULT_PLANS = [
  { name: 'Starter', amountPesewas: ghsToPesewas(10_000) },
  { name: 'Growth', amountPesewas: ghsToPesewas(25_000) },
  { name: 'Premium', amountPesewas: ghsToPesewas(50_000) },
  { name: 'Executive', amountPesewas: ghsToPesewas(75_000) },
  { name: 'Strategic', amountPesewas: ghsToPesewas(100_000) },
] as const;

export const DEFAULT_CYCLE_TARGET_PESEWAS = ghsToPesewas(6_300_000);
export const DEFAULT_INVESTOR_CYCLE_CAP_PESEWAS = ghsToPesewas(100_000);
