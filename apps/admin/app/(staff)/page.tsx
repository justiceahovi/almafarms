import { type Dashboard, type Role, formatGhs } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api, currentStaff } from '@/lib/api';
import { formatDay } from '@/lib/format';
import styles from './dashboard.module.css';

export const metadata: Metadata = { title: 'Dashboard' };

/** Work that waits for someone, with a link for the people who can open it. */
const WAITING: {
  key: keyof Dashboard['waiting'];
  label: string;
  href: string;
  roles: Role[];
}[] = [
  { key: 'kyc', label: 'Identity checks to review', href: '/kyc', roles: ['ops'] },
  {
    key: 'deposits',
    label: 'Deposits awaiting a second check',
    href: '/deposits?status=recorded',
    roles: ['finance', 'super_admin'],
  },
  {
    key: 'unmatched',
    label: 'Deposits without an investor',
    href: '/deposits?status=unmatched',
    roles: ['finance', 'super_admin'],
  },
  {
    key: 'cancellations',
    label: 'Cancellations to approve',
    href: '/investments?status=cancelling',
    roles: ['ops', 'finance', 'super_admin'],
  },
  {
    key: 'earnings',
    label: 'Earnings to approve',
    href: '/earnings',
    roles: ['finance', 'super_admin'],
  },
  {
    key: 'payouts',
    label: 'Payments to approve',
    href: '/payouts?status=recorded',
    roles: ['finance', 'super_admin'],
  },
  {
    key: 'payoutAccounts',
    label: 'Payout accounts to check',
    href: '/payouts/accounts',
    roles: ['finance', 'super_admin'],
  },
  {
    key: 'tickets',
    label: 'Questions and complaints to answer',
    href: '/support',
    roles: ['ops'],
  },
];

const people = (count: number) => `${count} ${count === 1 ? 'investor' : 'investors'}`;

export default async function DashboardPage() {
  const [{ name, role }, { cycle, uninvested, waiting }] = await Promise.all([
    currentStaff(),
    api<Dashboard>('admin/dashboard'),
  ]);
  const percent = cycle ? (cycle.raisedPesewas / cycle.targetPesewas) * 100 : 0;
  return (
    <>
      <h1>Welcome, {name}</h1>
      <ul className={styles.tiles}>
        {WAITING.map(({ key, label, href, roles }) => (
          <li key={key} className="card">
            <strong className={styles.number}>{waiting[key]}</strong>
            {roles.includes(role) ? <Link href={href}>{label}</Link> : label}
          </li>
        ))}
        <li className="card">
          <strong className={styles.number}>{formatGhs(uninvested.pesewas)}</strong>
          In balances, not invested yet, from {people(uninvested.investors)}
        </li>
      </ul>
      {cycle ? (
        <section className="card stack" aria-labelledby="cycle">
          <div className="pageHead">
            <div>
              <h2 id="cycle">{cycle.name}</h2>
              <p className="muted">
                {formatDay(cycle.opensOn)} to {formatDay(cycle.closesOn)}
              </p>
            </div>
            <span className={`badge ${cycle.status === 'open' ? '' : 'warn'}`}>
              {{ open: 'Open', settled: 'Settled', closed: 'Closed', draft: 'Draft' }[cycle.status]}
            </span>
          </div>
          <div>
            <p>
              <strong className={styles.number}>{formatGhs(cycle.raisedPesewas)}</strong>
              raised from {people(cycle.investors)}, {percent.toFixed(1)}% of the{' '}
              {formatGhs(cycle.targetPesewas)} target
            </p>
            <progress
              className={styles.progress}
              value={cycle.raisedPesewas}
              max={cycle.targetPesewas}
              aria-label="Raised of the target"
            />
          </div>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Investors</th>
                  <th scope="col">Investments</th>
                  <th scope="col">Raised</th>
                </tr>
              </thead>
              <tbody>
                {cycle.plans.map((plan) => (
                  <tr key={plan.id}>
                    <td>
                      <Link href={`/investments?cycleId=${cycle.id}&planId=${plan.id}`}>
                        {plan.name}
                      </Link>
                    </td>
                    <td>{plan.investors}</td>
                    <td>{plan.investments}</td>
                    <td>{formatGhs(plan.amountPesewas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">
            Someone who bought several plans is counted once in the total and once for each plan.
          </p>
        </section>
      ) : (
        <p className="notice warn">
          No cycle has been opened yet, so nobody can invest.{' '}
          {role === 'super_admin' && <Link href="/cycles">Open a cycle</Link>}
        </p>
      )}
    </>
  );
}
