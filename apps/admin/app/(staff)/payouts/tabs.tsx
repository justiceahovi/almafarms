import { PAYOUT_STATUSES, type PayoutStatus, type PayoutWaiting } from '@almafarms/shared';
import Link from 'next/link';
import { STATUS } from './labels';

interface TabsProps {
  current: PayoutStatus | 'due' | 'accounts';
  waiting: PayoutWaiting;
}

export function Tabs({ current, waiting }: TabsProps) {
  const tab = (value: TabsProps['current'], label: string, href: string, count = 0) => (
    <Link key={value} href={href} aria-current={value === current ? 'true' : undefined}>
      {label}
      {count > 0 && ` (${count})`}
    </Link>
  );
  return (
    <nav aria-label="Filter" className="filters">
      {tab('due', 'Balances to pay', '/payouts')}
      {PAYOUT_STATUSES.map((status) =>
        tab(
          status,
          STATUS[status].label,
          `/payouts?status=${status}`,
          status === 'recorded' ? waiting.payouts : 0,
        ),
      )}
      {tab('accounts', 'Accounts to check', '/payouts/accounts', waiting.accounts)}
    </nav>
  );
}
