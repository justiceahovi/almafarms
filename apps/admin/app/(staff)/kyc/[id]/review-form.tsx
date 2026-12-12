'use client';

import type { KycCase } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { reviewCase } from './actions';
import styles from './case.module.css';

type Decision = Parameters<typeof reviewCase>[1];

export function ReviewForm({ kyc }: { kyc: KycCase }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const decide = (question: string, review: Decision) => () => {
    if (!confirm(question)) return;
    startTransition(async () => {
      const result = await reviewCase(kyc.id, review);
      setError(result.error);
      if (!result.error) setReason('');
    });
  };
  const approved = kyc.status === 'approved';
  const canApprove = kyc.result === 'passed' && !kyc.duplicateCard;
  const noReason = reason.trim().length < 5;

  return (
    <section className="card stack" aria-labelledby="decision">
      <h2 id="decision">{approved ? 'Ask for more information' : 'Your decision'}</h2>
      {approved && (
        <p className="muted">
          This reopens the case. The investor cannot invest until you approve them again.
        </p>
      )}
      {!approved && !canApprove && (
        <p className="notice warn">
          {kyc.duplicateCard
            ? 'Another approved investor already uses this Ghana Card, so you cannot approve this case.'
            : 'You can approve only after the identity provider has confirmed this person.'}
        </p>
      )}
      <label className="field">
        Reason, sent to the investor
        <textarea
          rows={3}
          maxLength={500}
          value={reason}
          placeholder="For example: The photo of the back of your card is blurred. Take it again in good light."
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
      </label>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {!approved && (
          <button
            className="button"
            disabled={busy || !canApprove}
            onClick={decide(`Approve ${kyc.fullName}? They can then invest.`, {
              decision: 'approve',
            })}
          >
            Approve
          </button>
        )}
        <button
          className="button secondary"
          disabled={busy || noReason}
          onClick={decide(`Ask ${kyc.fullName} for more information?`, {
            decision: 'request_info',
            reason,
          })}
        >
          Ask for more information
        </button>
        {!approved && (
          <button
            className="button danger"
            disabled={busy || noReason}
            onClick={decide(`Reject ${kyc.fullName}?`, { decision: 'reject', reason })}
          >
            Reject
          </button>
        )}
      </div>
    </section>
  );
}
