'use client';

import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/attempt';

interface ReasonFormProps {
  action: (reason: string) => Promise<ActionResult>;
  label: string;
  button: string;
}

/** For saying no, which always needs a reason. */
export function ReasonForm({ action, label, button }: ReasonFormProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setError((await action(reason)).error);
        });
      }}
    >
      <label className="field">
        {label}
        <textarea
          rows={2}
          maxLength={500}
          value={reason}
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
      <div>
        <button className="button danger" disabled={busy || reason.trim().length < 5}>
          {button}
        </button>
      </div>
    </form>
  );
}
