import type { Metadata } from 'next';
import styles from './login.module.css';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="title">
        <p className={styles.brand}>AlmaCarmen</p>
        <h1 id="title">Almafarms admin</h1>
        <p className={styles.note}>Staff only. Sign-in is not available yet.</p>
        <form>
          <fieldset disabled className={styles.fields}>
            <label>
              Work email
              <input type="email" name="email" autoComplete="username" />
            </label>
            <label>
              Password
              <input type="password" name="password" autoComplete="current-password" />
            </label>
            <button type="submit">Sign in</button>
          </fieldset>
        </form>
      </section>
    </main>
  );
}
