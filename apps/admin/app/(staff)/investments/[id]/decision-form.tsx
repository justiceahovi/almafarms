'use client';

import { useState, useTransition } from 'react';
import { decideCancellation } from '../actions';

interface DecisionFormProps {
  id: string;
  amount: string;
  reason: string;
  canApprove: boolean;
}

export function DecisionForm({ id, amount, reason, canApprove }: DecisionFormProps) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const decide = (approve: boolean) => {
    startTransition(async () => {
      setError((await decideCancellation(id, approve, note)).error);
    });
  };
  return (
    <section className="card stack" aria-labelledby="decision">
      <h2 id="decision">Asked to cancel</h2>
      <p>“{reason}”</p>
      <p className="muted">
        Approving puts {amount} back in the investor’s balance and tells the investor, with this
        reason. It cannot be undone.
      </p>
      {!canApprove && (
        <p className="notice warn">You asked for this, so someone else has to approve it.</p>
      )}
      <label className="field">
        Note for staff (optional)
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
      <div className="actions">
        {canApprove && (
          <button
            type="button"
            className="button danger"
            disabled={busy}
            onClick={() => {
              decide(true);
            }}
          >
            Cancel the investment
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => {
            decide(false);
          }}
        >
          {canApprove ? 'Keep the investment' : 'Take the request back'}
        </button>
      </div>
    </section>
  );
}
