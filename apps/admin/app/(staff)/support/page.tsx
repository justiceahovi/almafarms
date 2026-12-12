import {
  type InvestorTicketPage,
  TICKET_KINDS,
  TICKET_KIND_LABELS,
  TICKET_STATUSES,
  ticketNumber,
  ticketQuerySchema,
} from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { STATUS } from './labels';

export const metadata: Metadata = { title: 'Support' };

type Search = Record<string, string | string[] | undefined>;

export default async function SupportPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = ticketQuerySchema.safeParse(await searchParams).data ?? ticketQuerySchema.parse({});
  const link = (path: string, change: object) => {
    const entries = Object.entries({ ...query, ...change }).filter(([, value]) => value);
    return `${path}?${new URLSearchParams(entries).toString()}`;
  };
  const page = await api<InvestorTicketPage>(link('admin/support', {}));
  return (
    <>
      <div>
        <h1>Support</h1>
        <p className="muted">
          Questions and complaints that investors sent in the app. Whoever has waited longest is at
          the top.
        </p>
      </div>
      <nav aria-label="Status" className="filters">
        {TICKET_STATUSES.map((value) => (
          <Link
            key={value}
            href={link('/support', { status: value, after: undefined })}
            aria-current={value === query.status ? 'true' : undefined}
          >
            {STATUS[value].label}
            {value === 'open' && page.open > 0 && ` (${page.open})`}
          </Link>
        ))}
      </nav>
      <nav aria-label="Kind" className="filters">
        {[undefined, ...TICKET_KINDS].map((value) => (
          <Link
            key={value ?? 'all'}
            href={link('/support', { kind: value, after: undefined })}
            aria-current={value === query.kind ? 'true' : undefined}
          >
            {value ? `${TICKET_KIND_LABELS[value]}s` : 'Both'}
          </Link>
        ))}
      </nav>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Number</th>
              <th scope="col">About</th>
              <th scope="col">Investor</th>
              <th scope="col">Kind</th>
              <th scope="col">{query.status === 'open' ? 'Waiting since' : 'Last change'}</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((ticket) => (
              <tr key={ticket.id}>
                <td>
                  <Link href={`/support/${ticket.id}`}>{ticketNumber(ticket.number)}</Link>
                </td>
                <td>{ticket.subject}</td>
                <td>
                  {ticket.investor.fullName}
                  <br />
                  <span className="muted">{ticket.investor.depositReference}</span>
                </td>
                <td>
                  <span className={`badge ${ticket.kind === 'complaint' ? 'bad' : ''}`}>
                    {TICKET_KIND_LABELS[ticket.kind]}
                  </span>
                </td>
                <td>{formatDateTime(ticket.statusAt)}</td>
              </tr>
            ))}
            {page.items.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  Nothing here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {page.next && (
        <nav aria-label="Pages" className="filters">
          <Link href={link('/support', { after: page.next })}>Next page</Link>
        </nav>
      )}
    </>
  );
}
