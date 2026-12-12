'use client';

import { useActionState } from 'react';
import { CodeField } from '@/components/front-door';
import { signIn } from '@/lib/auth-actions';

export function LoginForm() {
  const [state, submit, busy] = useActionState(signIn, {});
  return (
    <form action={submit} className="stack">
      {state.error && (
        <p className="notice bad" role="alert">
          {state.error}
        </p>
      )}
      {state.ticket ? (
        <>
          <p className="muted">Enter the 6-digit code from your authenticator app.</p>
          <CodeField key="code" label="Code" />
          <button className="button" disabled={busy}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          <button className="button secondary" name="restart" formNoValidate disabled={busy}>
            Use another account
          </button>
        </>
      ) : (
        <>
          <label className="field">
            Work email
            <input
              type="email"
              name="email"
              autoComplete="username"
              defaultValue={state.email}
              required
            />
          </label>
          <label className="field">
            Password
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
          <button className="button" disabled={busy}>
            {busy ? 'Checking…' : 'Continue'}
          </button>
          <p className="muted">
            Forgot your password or lost your phone? Ask a super admin to reset your access.
          </p>
        </>
      )}
    </form>
  );
}
