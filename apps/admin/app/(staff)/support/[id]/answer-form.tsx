'use client';

import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/attempt';
import { answer, closeTicket } from '../actions';

interface AnswerFormProps {
  id: string;
  /** The newest message on the screen. */
  seen: string;
  canClose: boolean;
}

export function AnswerForm({ id, seen, canClose }: AnswerFormProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const run = (work: () => Promise<ActionResult>) => {
    startTransition(async () => {
      const result = await work();
      setError(result.error);
      if (!result.error) setText('');
    });
  };
  const send = (close: boolean) => {
    run(() => answer(id, seen, text, close));
  };
  const empty = text.trim().length < 2;
  return (
    <form
      className="card stack"
      onSubmit={(event) => {
        event.preventDefault();
        send(false);
      }}
    >
      <label className="field">
        Your answer. The investor gets a message and reads it in the app.
        <textarea
          rows={5}
          maxLength={5_000}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </label>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="button" disabled={busy || empty}>
          Send answer
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={busy || empty}
          onClick={() => {
            send(true);
          }}
        >
          Send and close
        </button>
        {canClose && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || !empty}
            onClick={() => {
              run(() => closeTicket(id, seen));
            }}
          >
            Close without writing
          </button>
        )}
      </div>
    </form>
  );
}
