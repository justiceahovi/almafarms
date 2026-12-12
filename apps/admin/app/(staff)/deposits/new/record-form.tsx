'use client';

import { type InvestorSummary, type WaitingReceipt, today } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { FileLink } from '@/components/file-link';
import { formatDateTime } from '@/lib/format';
import { recordDeposit } from '../actions';
import styles from '../deposits.module.css';
import { InvestorPicker } from '../investor-picker';

interface RecordFormProps {
  receipts: WaitingReceipt[];
  chosen: WaitingReceipt | null;
}

export function RecordForm({ receipts, chosen }: RecordFormProps) {
  const [investor, setInvestor] = useState<InvestorSummary | null>(chosen?.investor ?? null);
  const [unknown, setUnknown] = useState(false);
  const [receiptId, setReceiptId] = useState(chosen?.id ?? '');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();

  const own = receipts.filter((receipt) => receipt.investor.id === investor?.id);
  const receipt = own.find(({ id }) => id === receiptId);
  const choose = (next: InvestorSummary | null) => {
    setInvestor(next);
    setReceiptId('');
  };

  return (
    <form
      className={`card stack ${styles.form}`}
      // Not a form action, which would empty the fields after an error.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (!investor && !unknown) {
          setError('Choose the investor, or tick that you do not know who sent it.');
          return;
        }
        startTransition(async () => {
          setError((await recordDeposit(form)).error);
        });
      }}
    >
      {!unknown && <InvestorPicker value={investor} onChange={choose} />}
      {!investor && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={unknown}
            onChange={(event) => {
              setUnknown(event.target.checked);
            }}
          />
          I do not know whose money this is. Put it in the unmatched queue.
        </label>
      )}
      <input type="hidden" name="investorId" value={investor?.id ?? ''} />
      <div className="fields">
        <label className="field">
          Amount in GHS
          <input name="amount" inputMode="decimal" autoComplete="off" required />
        </label>
        <label className="field">
          Date on the bank statement
          <input name="paidOn" type="date" max={today()} required />
        </label>
        <label className="field">
          Name of the payer
          <input name="payerName" maxLength={120} autoComplete="off" required />
        </label>
        <label className="field">
          Bank reference
          <input name="bankReference" maxLength={60} autoComplete="off" required />
        </label>
      </div>
      {own.length > 0 && (
        <label className="field">
          Receipt from the investor
          <select
            name="receiptId"
            value={receiptId}
            onChange={(event) => {
              setReceiptId(event.target.value);
            }}
          >
            <option value="">None of these</option>
            {own.map(({ id, uploadedAt }) => (
              <option key={id} value={id}>
                Sent {formatDateTime(uploadedAt)}
              </option>
            ))}
          </select>
        </label>
      )}
      {receipt ? (
        <FileLink file={receipt} label="Open the receipt" />
      ) : (
        <label className="field">
          Receipt, if you have one (photo or PDF, up to 10 MB)
          <input name="file" type="file" accept="image/jpeg,image/png,application/pdf" />
        </label>
      )}
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button className="button" disabled={busy}>
          {busy ? 'Saving…' : 'Record deposit'}
        </button>
      </div>
    </form>
  );
}
