'use client';

import type { BankAccount } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { saveBankAccount } from './actions';

const FIELDS: { name: keyof BankAccount; label: string; optional?: boolean }[] = [
  { name: 'bankName', label: 'Bank' },
  { name: 'branch', label: 'Branch (optional)', optional: true },
  { name: 'accountName', label: 'Account name' },
  { name: 'accountNumber', label: 'Account number' },
];

export function BankAccountForm({ account }: { account: BankAccount | null }) {
  const [result, setResult] = useState<{ error?: string }>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="card stack"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setResult(await saveBankAccount(form));
        });
      }}
    >
      <div className="fields">
        {FIELDS.map(({ name, label, optional }) => (
          <label key={name} className="field">
            {label}
            <input
              name={name}
              defaultValue={account?.[name]}
              autoComplete="off"
              required={!optional}
            />
          </label>
        ))}
      </div>
      <p className="muted">
        Read the number back from a bank letter before you save. A wrong digit sends investors’
        money to someone else.
      </p>
      {result && (
        <p className={`notice ${result.error ? 'bad' : ''}`} role="status">
          {result.error ?? 'Saved. Investors see this account now.'}
        </p>
      )}
      <div>
        <button className="button" disabled={busy}>
          {busy ? 'Saving…' : 'Save account'}
        </button>
      </div>
    </form>
  );
}
