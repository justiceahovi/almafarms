'use client';

import { type EarningsOverview, formatGhs, formatRate } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { calculateEarnings } from './actions';

interface CalculateFormProps {
  cycle: EarningsOverview['ready'][number];
  finance: boolean;
}

/** A closed cycle that still has to be paid back. */
export function CalculateForm({ cycle, finance }: CalculateFormProps) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const missing = cycle.plans.some(({ returnBasisPoints }) => returnBasisPoints === null);
  return (
    <form
      className="card stack"
      aria-label={cycle.cycleName}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError((await calculateEarnings(cycle.cycleId, form)).error);
        });
      }}
    >
      <h2>{cycle.cycleName}</h2>
      <p className="muted">
        This cycle is closed. Everyone gets their investment back, with the return of their plan on
        top.
      </p>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Investments</th>
              <th scope="col">Invested</th>
              <th scope="col">Return for the whole cycle</th>
            </tr>
          </thead>
          <tbody>
            {cycle.plans.map((plan) => (
              <tr key={plan.planVersionId}>
                <td>
                  {plan.planName}
                  <br />
                  <span className="muted">Version {plan.version}</span>
                </td>
                <td>{plan.investments}</td>
                <td>{formatGhs(plan.amountPesewas)}</td>
                <td>
                  {plan.returnBasisPoints !== null ? (
                    formatRate(plan.returnBasisPoints)
                  ) : finance ? (
                    <input
                      name={plan.planVersionId}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="%"
                      aria-label={`Return of ${plan.planName}, version ${plan.version}, in %`}
                      style={{ width: '7rem' }}
                      required
                    />
                  ) : (
                    <span className="muted">Not set</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {missing && (
        <p className="notice warn">
          A plan was signed before it had a return. Finance enters the percentage here, and the
          second person has to check it.
        </p>
      )}
      {cycle.cancelling > 0 && (
        <p className="notice warn">
          {cycle.cancelling} {cycle.cancelling === 1 ? 'cancellation waits' : 'cancellations wait'}{' '}
          for an answer. Decide that first, under Investments.
        </p>
      )}
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      {finance ? (
        <div>
          <button className="button" disabled={busy || cycle.cancelling > 0}>
            {busy ? 'Calculating…' : 'Calculate earnings'}
          </button>
        </div>
      ) : (
        <p className="muted">Finance calculates the earnings.</p>
      )}
    </form>
  );
}
