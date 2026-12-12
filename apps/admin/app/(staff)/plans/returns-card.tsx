'use client';

import { useState, useTransition } from 'react';
import { setReturnsVisible } from './actions';

export function ReturnsCard({ visible }: { visible: boolean }) {
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <section className="card stack" aria-labelledby="returns">
      <div className="pageHead">
        <h2 id="returns">Returns in the app</h2>
        <span className={`badge ${visible ? '' : 'warn'}`}>
          {visible ? 'Investors see them' : 'Hidden from investors'}
        </span>
      </div>
      <p className="muted">
        {visible
          ? 'Investors see the return of a plan before they invest, and it is in the agreement they sign.'
          : 'Investors do not see any return, and it is not in their agreement. Earnings are still calculated with the percentages below.'}
      </p>
      {!visible && (
        <label>
          <input
            type="checkbox"
            checked={approved}
            style={{ minHeight: 0, marginRight: '0.625rem' }}
            onChange={(event) => {
              setApproved(event.target.checked);
            }}
          />
          The board and the legal adviser have approved showing these returns.
        </label>
      )}
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button
          className="button secondary small"
          disabled={busy || (!visible && !approved)}
          onClick={() => {
            startTransition(async () => {
              setError((await setReturnsVisible(!visible)).error);
              setApproved(false);
            });
          }}
        >
          {visible ? 'Hide returns' : 'Show returns to investors'}
        </button>
      </div>
    </section>
  );
}
