import {
  type DuePage,
  type PayoutPage,
  dueQuerySchema,
  formatGhs,
  payoutNumber,
  payoutQuerySchema,
} from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api, currentStaff } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { DueList } from './due-list';
import { Tabs } from './tabs';

export const metadata: Metadata = { title: 'Payouts' };

type Search = Record<string, string | string[] | undefined>;

const Head = () => (
  <div>
    <h1>Payouts</h1>
    <p className="muted">
      Finance sends the money from the company’s own bank or Mobile Money and records it here. A
      second person approves it.
    </p>
  </div>
);

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  if (search.status === undefined) {
    const after = dueQuerySchema.safeParse(search).data?.after;
    const [staff, page] = await Promise.all([
      currentStaff(),
      api<DuePage>(`admin/payouts/due${after ? `?after=${after}` : ''}`),
    ]);
    return (
      <>
        <Head />
        <Tabs current="due" waiting={page.waiting} />
        <DueList page={page} finance={staff.role === 'finance'} />
      </>
    );
  }

  // A hand-edited address falls back to the ones waiting for a second check.
  const query = payoutQuerySchema.safeParse(search).data ?? payoutQuerySchema.parse({});
  const params = new URLSearchParams({
    status: query.status,
    ...(query.after && { after: query.after }),
  });
  const page = await api<PayoutPage>(`admin/payouts?${params.toString()}`);
  return (
    <>
      <Head />
      <Tabs current={query.status} waiting={page.waiting} />
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Payment</th>
              <th scope="col">Investor</th>
              <th scope="col">Amount</th>
              <th scope="col">Sent on</th>
              <th scope="col">Reference</th>
              <th scope="col">Recorded by</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <Link href={`/payouts/${item.id}`}>{payoutNumber(item.number)}</Link>
                </td>
                <td>
                  {item.investor.fullName}
                  <br />
                  <span className="muted">{item.investor.depositReference}</span>
                </td>
                <td>{formatGhs(item.amountPesewas)}</td>
                <td>{formatDay(item.paidOn)}</td>
                <td>{item.reference}</td>
                <td>
                  {item.recordedBy}
                  {item.status === 'recorded' && !item.canApprove && (
                    <>
                      <br />
                      <span className="muted">Someone else has to approve it</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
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
          <Link href={`/payouts?status=${query.status}&after=${page.next}`}>Next page</Link>
        </nav>
      )}
    </>
  );
}
