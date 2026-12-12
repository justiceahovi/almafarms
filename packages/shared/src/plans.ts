import { ghsToPesewas } from './money.js';

/** What the form for a new cycle starts with. Plans and the live values are in the database. */
export const DEFAULT_CYCLE_TARGET_PESEWAS = ghsToPesewas(6_300_000);
export const DEFAULT_INVESTOR_CYCLE_CAP_PESEWAS = ghsToPesewas(100_000);
