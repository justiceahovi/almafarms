import type { ReactNode } from 'react';
import styles from './front-door.module.css';

/** The centred card used before sign-in. */
export function FrontDoor({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.page}>
      <section className={`card ${styles.card}`} aria-labelledby="title">
        <p className={styles.brand}>Almafarms admin</p>
        <h1 id="title">{title}</h1>
        {children}
      </section>
    </main>
  );
}

export function CodeField({ label }: { label: string }) {
  return (
    <label className="field">
      {label}
      <input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        title="6 digits"
        required
      />
    </label>
  );
}
