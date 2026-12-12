'use client';

import type { InvestorSummary } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { matchDeposit } from '../actions';
import { InvestorPicker } from '../investor-picker';

export function MatchForm({ id }: { id: string }) {
  const [investor, setInvestor] = useState<InvestorSummary | null>(null);
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <div className="stack">
      <InvestorPicker value={investor} onChange={setInvestor} />
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      {investor && (
        <div>
          <button
            className="button"
            disabled={busy}
            onClick={() => {
              startTransition(async () => {
                setError((await matchDeposit(id, investor.id)).error);
              });
            }}
          >
            This is {investor.fullName}’s money
          </button>
        </div>
      )}
    </div>
  );
}
