'use client';

import { type Plan, formatGhs, formatRate, pesewasInput } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/attempt';
import { formatDateTime } from '@/lib/format';
import { savePlan, setPlanActive } from './actions';

export function PlanCard({ plan }: { plan: Plan }) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const run = (work: () => Promise<ActionResult>) => {
    startTransition(async () => {
      setError((await work()).error);
    });
  };
  return (
    <section className="card stack" aria-label={plan.name}>
      <div className="pageHead">
        <div>
          <h2>{plan.name}</h2>
          <p>
            {formatGhs(plan.amountPesewas)},{' '}
            {plan.returnBasisPoints === null
              ? 'no return set yet'
              : `${formatRate(plan.returnBasisPoints)} return for the whole cycle`}
          </p>
          <p className="muted">
            Version {plan.version}, {formatDateTime(plan.updatedAt)}
            {plan.updatedBy && ` by ${plan.updatedBy}`}
          </p>
        </div>
        <div className="actions">
          <span className={`badge ${plan.active ? '' : 'bad'}`}>
            {plan.active ? 'Available' : 'Not available'}
          </span>
          <button
            className="button secondary small"
            disabled={busy}
            onClick={() => {
              run(() => setPlanActive(plan.id, !plan.active));
            }}
          >
            {plan.active ? 'Make unavailable' : 'Make available'}
          </button>
        </div>
      </div>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <details>
        <summary>Read or change the terms</summary>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run(() => savePlan(plan.id, plan.version, form));
          }}
        >
          <div className="fields">
            <label className="field">
              Name
              <input name="name" defaultValue={plan.name} maxLength={50} required />
            </label>
            <label className="field">
              Amount in GHS
              <input
                name="amount"
                inputMode="decimal"
                defaultValue={pesewasInput(plan.amountPesewas)}
                required
              />
            </label>
            <label className="field">
              Return for the whole cycle, in %
              <input
                name="rate"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Empty while not decided"
                defaultValue={
                  plan.returnBasisPoints === null ? '' : String(plan.returnBasisPoints / 100)
                }
              />
            </label>
          </div>
          <label className="field">
            Terms
            <textarea name="terms" rows={10} defaultValue={plan.terms} required />
          </label>
          <label className="field">
            Risk notice
            <textarea name="riskNotice" rows={4} defaultValue={plan.riskNotice} required />
          </label>
          <div>
            <button className="button" disabled={busy}>
              Save as version {plan.version + 1}
            </button>
          </div>
        </form>
      </details>
    </section>
  );
}
