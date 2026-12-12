'use client';

import { type InviteDetails, ROLE_LABELS } from '@almafarms/shared';
import { useActionState, useEffect, useState } from 'react';
import { CodeField } from '@/components/front-door';
import { type InviteView, acceptInvite, openInvite } from '@/lib/auth-actions';
import styles from './invite.module.css';

/** The token is after the # in the link, which browsers never send to a server by themselves. */
export function InviteForm() {
  const [token, setToken] = useState('');
  const [view, setView] = useState<InviteView>();

  useEffect(() => {
    const fromLink = window.location.hash.slice(1);
    void openInvite(fromLink).then((result) => {
      setToken(fromLink);
      setView(result);
    });
  }, []);

  if (!view) return <p className="muted">Opening your invite…</p>;
  if ('error' in view) {
    return (
      <p className="notice bad" role="alert">
        {view.error}
      </p>
    );
  }
  return <Setup token={token} details={view.details} qr={view.qr} />;
}

function Setup({
  token,
  details,
  qr,
}: {
  token: string;
  details: InviteDetails;
  qr: string | null;
}) {
  const [state, submit, busy] = useActionState(acceptInvite.bind(null, token), {});
  const [passwords, setPasswords] = useState({ password: '', repeat: '' });
  const passwordField = (name: keyof typeof passwords) => ({
    type: 'password',
    name,
    minLength: 10,
    maxLength: 128,
    autoComplete: 'new-password',
    required: true,
    // Controlled, so a wrong code does not empty the passwords.
    value: passwords[name],
    onChange: (event: { target: { value: string } }) => {
      setPasswords({ ...passwords, [name]: event.target.value });
    },
  });

  return (
    <form action={submit} className="stack">
      <p>
        Welcome, {details.name}. You are joining as <strong>{ROLE_LABELS[details.role]}</strong>{' '}
        with {details.email}.
      </p>
      {/* Lets password managers save the right account. */}
      <input type="email" autoComplete="username" value={details.email} readOnly hidden />
      <label className="field">
        Choose a password
        <input {...passwordField('password')} aria-describedby="password-help" />
      </label>
      <p id="password-help" className="muted">
        At least 10 characters. A few words together work well.
      </p>
      <label className="field">
        Repeat the password
        <input {...passwordField('repeat')} />
      </label>
      {details.twoFactor && qr && (
        <>
          <div className="stack">
            <h2>Two-step sign-in</h2>
            <p>
              Scan this with an authenticator app, such as Google Authenticator or Microsoft
              Authenticator. You need a code from it every time you sign in.
            </p>
            {/* A data URL made for this page, so next/image has nothing to optimise. */}
            <img src={qr} alt="QR code for your authenticator app" className={styles.qr} />
            <details>
              <summary>Cannot scan it?</summary>
              <p>Enter this key in the app:</p>
              <code className={styles.key}>
                {details.twoFactor.secret.match(/.{4}/g)?.join(' ')}
              </code>
            </details>
          </div>
          <CodeField label="6-digit code from the app" />
        </>
      )}
      {state.error && (
        <p className="notice bad" role="alert">
          {state.error}
        </p>
      )}
      <button className="button" disabled={busy}>
        {busy ? 'Setting up…' : 'Finish and sign in'}
      </button>
    </form>
  );
}
