'use client';

import {
  type DueInvestor,
  type PayoutAccount,
  formatGhs,
  pesewasInput,
  today,
} from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { recordPayout } from './actions';

interface RecordFormProps {
  due: DueInvestor;
  account: PayoutAccount;
}

/** Filled in after the money was sent from the company's bank or Mobile Money. */
export function RecordForm({ due: { investor, balancePesewas }, account }: RecordFormProps) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="stack"
      // Not a form action, which would empty the fields after an error.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError((await recordPayout(investor.id, account.id, form)).error);
        });
      }}
    >
      <p>
        Send the money first, to <strong>{account.accountName}</strong>, {account.provider},{' '}
        <strong>{account.number}</strong>. Then fill this in.
      </p>
      <div className="fields">
        <label className="field">
          Amount sent, in GHS
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={pesewasInput(balancePesewas)}
            required
          />
        </label>
        <label className="field">
          Date you sent it
          <input name="paidOn" type="date" max={today()} defaultValue={today()} required />
        </label>
        <label className="field">
          Transaction reference
          <input name="reference" maxLength={60} autoComplete="off" required />
        </label>
      </div>
      <p className="muted">
        At most {formatGhs(balancePesewas)}. It comes off the investor’s balance as soon as you
        save.
      </p>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button className="button" disabled={busy}>
          {busy ? 'Saving…' : 'Record payment'}
        </button>
      </div>
    </form>
  );
}
