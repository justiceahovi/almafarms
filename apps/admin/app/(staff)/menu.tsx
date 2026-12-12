'use client';

import type { Role } from '@almafarms/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './shell.module.css';

// Only hides links. The API decides who can open what.
const ITEMS: { href: string; label: string; roles?: Role[] }[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/kyc', label: 'Identity checks', roles: ['ops'] },
  { href: '/deposits', label: 'Deposits', roles: ['finance', 'super_admin'] },
  { href: '/investments', label: 'Investments' },
  { href: '/earnings', label: 'Earnings', roles: ['finance', 'super_admin'] },
  { href: '/payouts', label: 'Payouts', roles: ['finance', 'super_admin'] },
  { href: '/reports', label: 'Reports', roles: ['ops'] },
  { href: '/support', label: 'Support', roles: ['ops'] },
  { href: '/cycles', label: 'Cycles', roles: ['super_admin'] },
  { href: '/plans', label: 'Plans', roles: ['super_admin'] },
  { href: '/bank-account', label: 'Bank account', roles: ['super_admin'] },
  { href: '/staff', label: 'Staff and roles', roles: ['super_admin'] },
  { href: '/audit', label: 'Audit log', roles: ['super_admin'] },
];

export function Menu({ role }: { role: Role }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className={styles.menu}>
      {ITEMS.filter((item) => !item.roles || item.roles.includes(role)).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={
            (item.href === '/' ? path === '/' : path.startsWith(item.href)) ? 'page' : undefined
          }
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
