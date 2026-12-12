import { type DepositPage, depositNumber, depositQuerySchema, formatGhs } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api, currentStaff } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { Tabs } from './tabs';

export const metadata: Metadata = { title: 'Deposits' };

type Search = Record<string, string | string[] | undefined>;

export default async function DepositsPage({ searchParams }: { searchParams: Promise<Search> }) {
  // A hand-edited address falls back to the ones waiting for a second check.
  const query =
    depositQuerySchema.safeParse(await searchParams).data ?? depositQuerySchema.parse({});
  const params = new URLSearchParams({
    status: query.status,
    ...(query.after && { after: query.after }),
  });
  const [staff, page] = await Promise.all([
    currentStaff(),
    api<DepositPage>(`admin/deposits?${params.toString()}`),
  ]);
  const finance = staff.role === 'finance';
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Deposits</h1>
          <p className="muted">
            One person records a bank transfer and another confirms it. Only then can the investor
            use the money.
          </p>
        </div>
        {finance && (
          <Link href="/deposits/new" className="button">
            Record a deposit
          </Link>
        )}
      </div>
      <Tabs current={query.status} waiting={page.waiting} finance={finance} />
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Deposit</th>
              <th scope="col">Investor</th>
              <th scope="col">Amount</th>
              <th scope="col">Paid on</th>
              <th scope="col">Bank reference</th>
              <th scope="col">Recorded by</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <Link href={`/deposits/${item.id}`}>{depositNumber(item.number)}</Link>
                </td>
                <td>
                  {item.investor ? (
                    <>
                      {item.investor.fullName}
                      <br />
                      <span className="muted">{item.investor.depositReference}</span>
                    </>
                  ) : (
                    <span className="muted">Paid by {item.payerName}</span>
                  )}
                </td>
                <td>{formatGhs(item.amountPesewas)}</td>
                <td>{formatDay(item.paidOn)}</td>
                <td>{item.bankReference}</td>
                <td>
                  {item.recordedBy}
                  {item.status === 'recorded' && !item.canConfirm && (
                    <>
                      <br />
                      <span className="muted">Someone else has to confirm it</span>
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
          <Link href={`/deposits?status=${query.status}&after=${page.next}`}>Next page</Link>
        </nav>
      )}
    </>
  );
}
