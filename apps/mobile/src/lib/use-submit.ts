import { useState } from 'react';
import type { z } from 'zod';
import { ApiFailure } from './session-manager';

/** Runs a form action: one at a time, with its error ready to show. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function submit(work: () => Promise<unknown>): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }

  // Keep the feedback for untouched fields when an input changes.
  function clearError(field?: string) {
    setFailure((current) => {
      if (!current || !field || !Object.keys(current.fields).length) return null;
      if (!current.fields[field]) return current;
      const remaining = { ...current.fields };
      delete remaining[field];
      return Object.keys(remaining).length
        ? new ApiFailure(current.code, current.message, remaining)
        : null;
    });
  }

  const fields = failure?.fields ?? {};
  // An error about a field is shown at the field, not twice.
  const invalid = Object.keys(fields).length > 0;
  const error = failure && !invalid ? failure.message : undefined;
  return { busy, error, fields, invalid, submit, clearError };
}

/** The same rules the server uses, checked before anything is sent. */
export function check<T extends z.ZodType>(schema: T, input: z.input<T>): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[String(issue.path[0])] ??= issue.message;
  throw new ApiFailure('invalid_input', 'Check the form', fields);
}
