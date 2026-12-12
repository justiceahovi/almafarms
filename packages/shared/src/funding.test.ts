import { expect, it } from 'vitest';
import {
  acceptsInvestments,
  bankAccountSchema,
  cycleSchema,
  recordDepositSchema,
} from './funding.js';

const deposit = {
  investorId: null,
  amountPesewas: 2_000_000,
  paidOn: '2026-12-11',
  payerName: 'Ama Mensah',
  bankReference: ' gcb 88412093 ',
  receiptId: null,
};

it('recognises one bank reference however it is typed', () => {
  expect(recordDepositSchema.parse(deposit).bankReference).toBe('GCB88412093');
});

it('refuses a deposit of nothing, of part of a pesewa, or from the future', () => {
  const ok = (change: object) => recordDepositSchema.safeParse({ ...deposit, ...change }).success;
  expect(ok({})).toBe(true);
  expect(ok({ amountPesewas: 0 })).toBe(false);
  expect(ok({ amountPesewas: 10.5 })).toBe(false);
  expect(ok({ amountPesewas: NaN })).toBe(false);
  expect(ok({ paidOn: '2999-01-01' })).toBe(false);
});

it('accepts investments from the first to the last day of an open cycle', () => {
  const cycle = { status: 'open', opensOn: '2026-12-01', closesOn: '2026-12-31' } as const;
  const on = (day: string, status: 'open' | 'closed' = 'open') =>
    acceptsInvestments({ ...cycle, status }, day);
  expect([on('2026-11-30'), on('2026-12-01'), on('2026-12-31'), on('2027-01-01')]).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(on('2026-12-10', 'closed')).toBe(false);
});

it('checks cycle dates and account numbers', () => {
  const cycle = { name: '2027', opensOn: '2027-03-01', closesOn: '2027-02-01', targetPesewas: 1 };
  expect(cycleSchema.safeParse(cycle).success).toBe(false);
  const account = { bankName: 'GCB', branch: '', accountName: 'AlmaCarmen' };
  const number = (accountNumber: string) =>
    bankAccountSchema.safeParse({ ...account, accountNumber }).data?.accountNumber;
  expect(number('1234 5678-9012')).toBe('123456789012');
  expect(number('12AB5678')).toBeUndefined();
});
