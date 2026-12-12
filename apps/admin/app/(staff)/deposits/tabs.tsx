import { DEPOSIT_STATUSES, type DepositPage, type DepositStatus } from '@almafarms/shared';
import Link from 'next/link';
import { STATUS } from './labels';

interface TabsProps {
  current: DepositStatus | 'receipts';
  waiting: DepositPage['waiting'];
  /** Only Finance works with receipts. */
  finance: boolean;
}

export function Tabs({ current, waiting, finance }: TabsProps) {
  const counts: Partial<Record<TabsProps['current'], number>> = waiting;
  const tab = (value: TabsProps['current'], label: string, href: string) => (
    <Link key={value} href={href} aria-current={value === current ? 'true' : undefined}>
      {label}
      {counts[value] ? ` (${counts[value]})` : ''}
    </Link>
  );
  return (
    <nav aria-label="Filter" className="filters">
      {DEPOSIT_STATUSES.map((status) =>
        tab(status, STATUS[status].label, `/deposits?status=${status}`),
      )}
      {finance && tab('receipts', 'Receipts from investors', '/deposits/receipts')}
    </nav>
  );
}
