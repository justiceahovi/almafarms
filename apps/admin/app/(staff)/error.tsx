'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function StaffError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="stack" role="alert">
      <h1>This page did not load</h1>
      <p>You may not have access to it, or the server could not be reached.</p>
      <div>
        <button className="button" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
