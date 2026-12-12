'use client';

import { useState, useTransition } from 'react';
import { verifyAccount } from '../actions';

export function VerifyButton({ id }: { id: string }) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <div className="stack">
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button
          className="button"
          disabled={busy}
          onClick={() => {
            startTransition(async () => {
              setError((await verifyAccount(id)).error);
            });
          }}
        >
          {busy ? 'Saving…' : 'I checked it, use this account'}
        </button>
      </div>
    </div>
  );
}
