'use client';

import { useState, useTransition } from 'react';
import { createReport } from '../actions';
import { type CycleChoice, ReportFields } from '../report-fields';
import styles from '../reports.module.css';

export function NewReportForm({ cycles }: { cycles: CycleChoice[] }) {
  const [error, setError] = useState<string>();
  const [busy, startTransition] = useTransition();
  return (
    <form
      className={`card stack ${styles.form}`}
      // Not a form action, which would empty the fields after an error.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError((await createReport(form)).error);
        });
      }}
    >
      <ReportFields cycles={cycles} />
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <button className="button" disabled={busy}>
          {busy ? 'Saving…' : 'Save draft'}
        </button>
      </div>
    </form>
  );
}
