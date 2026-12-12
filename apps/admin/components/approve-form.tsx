'use client';

import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/attempt';

interface ApproveFormProps {
  title: string;
  hint: string;
  /** What the second person has to look at themselves. */
  checks: string[];
  button: string;
  action: (note: string) => Promise<ActionResult>;
}

/** For the second person, who ticks what they checked and can leave a note. */
export function ApproveForm({ title, hint, checks, button, action }: ApproveFormProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="card stack"
      aria-labelledby="check"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setError((await action(note)).error);
        });
      }}
    >
      <h2 id="check">{title}</h2>
      <p className="muted">{hint}</p>
      {checks.map((check) => (
        <label key={check} style={{ display: 'flex', gap: '0.625rem' }}>
          <input
            type="checkbox"
            checked={checked[check] ?? false}
            style={{ minHeight: 0, flexShrink: 0 }}
            onChange={(event) => {
              setChecked({ ...checked, [check]: event.target.checked });
            }}
          />
          {check}
        </label>
      ))}
      <label className="field">
        Note (optional)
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
      <div>
        <button className="button" disabled={busy || !checks.every((check) => checked[check])}>
          {busy ? 'Saving…' : button}
        </button>
      </div>
    </form>
  );
}
