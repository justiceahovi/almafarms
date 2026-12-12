import { ROLE_LABELS } from '@almafarms/shared';
import type { ReactNode } from 'react';
import { currentStaff } from '@/lib/api';
import { signOut } from '@/lib/auth-actions';
import { Menu } from './menu';
import styles from './shell.module.css';

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const account = await currentStaff();
  return (
    <div className={styles.shell}>
      <header className={styles.side}>
        <div className={styles.brand}>
          <strong>Almafarms</strong>
          <span>Staff admin</span>
        </div>
        <Menu role={account.role} />
        <div className={styles.person}>
          <p>
            {account.name} · {ROLE_LABELS[account.role]}
          </p>
          <form action={signOut}>
            <button className={styles.signOut}>Sign out</button>
          </form>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
