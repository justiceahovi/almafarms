import {
  type InvestmentPage,
  formatGhs,
  investmentNumber,
  investmentQuerySchema,
} from '@almafarms/shared';
import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import styles from './investments.module.css';
import { statusOf } from './labels';

export const metadata: Metadata = { title: 'Investments' };

type Search = Record<string, string | string[] | undefined>;

const TABS = [
  { value: 'active', label: 'Active' },
  { value: 'matured', label: 'Ended' },
  { value: 'cancelling', label: 'Waiting for approval to cancel' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

export default async function InvestmentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  // Empty fields of the form arrive as empty text.
  const filled = Object.entries(await searchParams).filter(([, value]) => value !== '');
  const query =
    investmentQuerySchema.safeParse(Object.fromEntries(filled)).data ??
    investmentQuerySchema.parse({});
  const link = (path: string, change: object) => {
    const entries = Object.entries({ ...query, ...change }).filter(([, value]) => value);
    return `${path}?${new URLSearchParams(entries).toString()}`;
  };
  const page = await api<InvestmentPage>(link('admin/investments', {}));
  return (
    <>
      <div>
        <h1>Investments</h1>
        <p className="muted">
          Investors make these themselves in the app, by signing an agreement and paying from their
          balance.
        </p>
      </div>
      <nav aria-label="Filter" className="filters">
        {TABS.map(({ value, label }) => (
          <Link
            key={value}
            href={link('/investments', { status: value, after: undefined })}
            aria-current={value === query.status ? 'true' : undefined}
          >
            {label}
            {value === 'cancelling' && page.cancelling > 0 && ` (${page.cancelling})`}
          </Link>
        ))}
      </nav>
      <Form action="/investments" className={styles.search} key={JSON.stringify(query)}>
        <input type="hidden" name="status" value={query.status} />
        <label className="field">
          Investor
          <input name="q" defaultValue={query.q} placeholder="Name, phone or reference" />
        </label>
        <label className="field">
          Plan
          <select name="planId" defaultValue={query.planId ?? ''}>
            <option value="">All plans</option>
            {page.plans.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Cycle
          <select name="cycleId" defaultValue={query.cycleId ?? ''}>
            <option value="">All cycles</option>
            {page.cycles.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button className="button secondary">Show</button>
      </Form>
      <p>
        <strong>{formatGhs(page.total.amountPesewas)}</strong> in {page.total.count}{' '}
        {page.total.count === 1 ? 'investment' : 'investments'}
      </p>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Investment</th>
              <th scope="col">Investor</th>
              <th scope="col">Plan</th>
              <th scope="col">Amount</th>
              <th scope="col">Signed</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((item) => {
              const status = statusOf(item);
              return (
                <tr key={item.id}>
                  <td>
                    <Link href={`/investments/${item.id}`}>{investmentNumber(item.number)}</Link>
                  </td>
                  <td>
                    {item.investor.fullName}
                    <br />
                    <span className="muted">{item.investor.depositReference}</span>
                  </td>
                  <td>
                    {item.planName}
                    <br />
                    <span className="muted">{item.cycleName}</span>
                  </td>
                  <td>{formatGhs(item.amountPesewas)}</td>
                  <td>{formatDateTime(item.signedAt)}</td>
                  <td>
                    <span className={`badge ${status.tone}`}>{status.label}</span>
                  </td>
                </tr>
              );
            })}
            {page.items.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nothing here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {page.next && (
        <nav aria-label="Pages" className="filters">
          <Link href={link('/investments', { after: page.next })}>Next page</Link>
        </nav>
      )}
    </>
  );
}
