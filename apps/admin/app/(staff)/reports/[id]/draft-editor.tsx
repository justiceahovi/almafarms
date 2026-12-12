'use client';

import type { StaffReportDetail } from '@almafarms/shared';
import { useState, useTransition } from 'react';
import { FileLink } from '@/components/file-link';
import type { ActionResult } from '@/lib/attempt';
import { addPdf, publishReport, removePdf, saveReport } from '../actions';
import { type CycleChoice, ReportFields } from '../report-fields';

interface DraftEditorProps {
  report: StaffReportDetail;
  cycles: CycleChoice[];
}

export function DraftEditor({ report, cycles }: DraftEditorProps) {
  const { id, revision, pdf, investors } = report;
  const [unsaved, setUnsaved] = useState(false);
  const [message, setMessage] = useState<{ error?: string; done?: string }>({});
  const [busy, startTransition] = useTransition();
  const run = (work: () => Promise<ActionResult>, done: string, after?: () => void) => {
    setMessage({});
    startTransition(async () => {
      const { error } = await work();
      setMessage(error ? { error } : { done });
      if (!error) after?.();
    });
  };
  const ready = !busy && !unsaved;

  return (
    <>
      <div aria-live="polite">
        {message.error && <p className="notice bad">{message.error}</p>}
        {message.done && <p className="notice">{message.done}</p>}
      </div>
      <div className="columns">
        <form
          className="card stack"
          onChange={() => {
            setUnsaved(true);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run(
              () => saveReport(id, revision, form),
              'Saved.',
              () => {
                setUnsaved(false);
              },
            );
          }}
        >
          <ReportFields cycles={cycles} report={report} />
          <div>
            <button className="button secondary" disabled={busy || !unsaved}>
              Save draft
            </button>
          </div>
        </form>

        <div className="stack">
          <section className="card stack" aria-labelledby="pdf">
            <h2 id="pdf">PDF (optional)</h2>
            {pdf && <FileLink file={pdf} label="PDF of this report" />}
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                const element = event.currentTarget;
                const form = new FormData(element);
                run(
                  () => addPdf(id, form),
                  'PDF added.',
                  () => {
                    element.reset();
                  },
                );
              }}
            >
              <label className="field">
                {pdf ? 'Use another PDF' : 'Choose a PDF, up to 10 MB'}
                <input name="file" type="file" accept="application/pdf" required />
              </label>
              <div className="actions">
                <button className="button secondary small" disabled={!ready}>
                  {pdf ? 'Replace PDF' : 'Add PDF'}
                </button>
                {pdf && (
                  <button
                    type="button"
                    className="button danger small"
                    disabled={!ready}
                    onClick={() => {
                      run(() => removePdf(id), 'PDF removed.');
                    }}
                  >
                    Remove PDF
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="card stack" aria-labelledby="publish">
            <h2 id="publish">Publish</h2>
            <p className="muted">
              {investors === 1 ? '1 investor gets' : `All ${investors} investors get`} a message and
              can read the report in the app. A published report cannot be edited, only withdrawn.
            </p>
            {unsaved && <p className="notice warn">Save your changes first.</p>}
            <div>
              <button
                type="button"
                className="button"
                disabled={!ready}
                onClick={() => {
                  run(() => publishReport(id, revision), 'Published.');
                }}
              >
                Publish to all investors
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
