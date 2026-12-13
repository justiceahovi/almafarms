'use client';

import {
  type Cycle,
  DEFAULT_CYCLE_TARGET_PESEWAS,
  acceptsInvestments,
  formatGhs,
  pesewasInput,
  today,
} from '@almafarms/shared';
import { useRef, useState, useTransition } from 'react';
import { formatDay } from '@/lib/format';
import { saveCycle, setCycleStatus } from './actions';

/** What the status means today, because an open cycle can still be outside its dates. */
function describe(cycle: Cycle): { label: string; tone: string } {
  if (cycle.status === 'draft') return { label: 'Draft', tone: 'warn' };
  if (cycle.status === 'settled') return { label: 'Settled', tone: '' };
  if (cycle.status === 'closed') return { label: 'Closed', tone: 'bad' };
  if (acceptsInvestments(cycle)) return { label: 'Open', tone: '' };
  return cycle.opensOn > today()
    ? { label: `Opens on ${formatDay(cycle.opensOn)}`, tone: 'warn' }
    : { label: 'Closing date has passed', tone: 'bad' };
}

export function CycleCard({ cycle }: { cycle: Cycle }) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const { label, tone } = describe(cycle);
  const open = cycle.status === 'open';
  return (
    <section className="card stack" aria-label={cycle.name}>
      <div className="pageHead">
        <div>
          <h2>{cycle.name}</h2>
          <p className="muted">
            {formatDay(cycle.opensOn)} to {formatDay(cycle.closesOn)}, target{' '}
            {formatGhs(cycle.targetPesewas)}.{' '}
            {cycle.endsOn
              ? `Expected to end on ${formatDay(cycle.endsOn)}.`
              : 'No end date yet, so investors do not see their earnings grow.'}
          </p>
        </div>
        <div className="actions">
          <span className={`badge ${tone}`}>{label}</span>
          {cycle.status !== 'settled' && (
            <button
              className={`button small ${open ? 'secondary' : ''}`}
              disabled={busy}
              onClick={() => {
                startTransition(async () => {
                  setError((await setCycleStatus(cycle.id, open ? 'closed' : 'open')).error);
                });
              }}
            >
              {open ? 'Close cycle' : cycle.status === 'closed' ? 'Open again' : 'Open cycle'}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      {cycle.status !== 'settled' && (
        <details>
          <summary>Change</summary>
          <CycleForm cycle={cycle} button="Save changes" />
        </details>
      )}
    </section>
  );
}

export function NewCycle() {
  return (
    <section className="card stack" aria-labelledby="new">
      <h2 id="new">New cycle</h2>
      <CycleForm cycle={null} button="Create as draft" />
    </section>
  );
}

function CycleForm({ cycle, button }: { cycle: Cycle | null; button: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<{ error?: string }>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      ref={form}
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(async () => {
          const saved = await saveCycle(cycle?.id ?? null, data);
          setResult(saved);
          if (!cycle && !saved.error) form.current?.reset();
        });
      }}
    >
      <div className="fields">
        <label className="field">
          Name
          <input
            name="name"
            defaultValue={cycle?.name}
            placeholder="2027 farming cycle"
            maxLength={80}
            required
          />
        </label>
        <label className="field">
          First day to invest
          <input name="opensOn" type="date" defaultValue={cycle?.opensOn} required />
        </label>
        <label className="field">
          Last day to invest
          <input name="closesOn" type="date" defaultValue={cycle?.closesOn} required />
        </label>
        <label className="field">
          Expected end, when investors are paid
          <input name="endsOn" type="date" defaultValue={cycle?.endsOn ?? ''} />
        </label>
        <label className="field">
          Target in GHS
          <input
            name="target"
            inputMode="decimal"
            defaultValue={pesewasInput(cycle?.targetPesewas ?? DEFAULT_CYCLE_TARGET_PESEWAS)}
            required
          />
        </label>
      </div>
      {result && (
        <p className={`notice ${result.error ? 'bad' : ''}`} role="status">
          {result.error ?? 'Saved.'}
        </p>
      )}
      <div>
        <button className="button" disabled={busy}>
          {button}
        </button>
      </div>
    </form>
  );
}
