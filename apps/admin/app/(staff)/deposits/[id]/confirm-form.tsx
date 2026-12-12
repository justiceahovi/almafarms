'use client';

import { type DepositDetail, formatGhs } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { formatDay } from '@/lib/format';
import { confirmDeposit } from '../actions';
import styles from '../deposits.module.css';

export function ConfirmForm({ deposit }: { deposit: DepositDetail }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const amount = formatGhs(deposit.amountPesewas);
  const checks = [
    `${amount} is on the bank statement for ${formatDay(deposit.paidOn)}`,
    `The bank reference is ${deposit.bankReference}`,
    'The payer is the investor, or a note below explains the difference',
  ];
  return (
    <form
      className="card stack"
      aria-labelledby="check"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setError((await confirmDeposit(deposit.id, note)).error);
        });
      }}
    >
      <h2 id="check">Your check</h2>
      <p className="muted">Look at the bank statement yourself, not only at the receipt.</p>
      <div>
        {checks.map((check) => (
          <label key={check} className={styles.check}>
            <input
              type="checkbox"
              checked={checked[check] ?? false}
              onChange={(event) => {
                setChecked({ ...checked, [check]: event.target.checked });
              }}
            />
            {check}
          </label>
        ))}
      </div>
      <label className="field">
        Note (optional)
        <textarea
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </label>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button className="button" disabled={busy || !checks.every((check) => checked[check])}>
          {busy ? 'Confirming…' : `Confirm and credit ${amount}`}
        </button>
      </div>
      <p className="muted">The investor is told straight away. This cannot be undone here.</p>
    </form>
  );
}
