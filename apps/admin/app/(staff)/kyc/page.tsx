import {
  INVESTOR_TYPE_LABELS,
  KYC_STATUSES,
  type KycQueuePage,
  kycQueueQuerySchema,
} from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { RESULT, STATUS } from './labels';

export const metadata: Metadata = { title: 'Identity checks' };

type Search = Record<string, string | string[] | undefined>;

export default async function KycPage({ searchParams }: { searchParams: Promise<Search> }) {
  // A hand-edited address falls back to the waiting cases.
  const query = kycQueueQuerySchema.safeParse(await searchParams).data ?? {
    status: 'pending' as const,
  };
  const page = await api<KycQueuePage>(
    `admin/kyc?${new URLSearchParams({ status: query.status, ...('after' in query && query.after && { after: query.after }) }).toString()}`,
  );
  return (
    <>
      <div>
        <h1>Identity checks</h1>
        <p className="muted">
          Nobody can invest until you approve them here. The oldest waiting case is first.
        </p>
      </div>
      <nav aria-label="Filter" className="filters">
        {KYC_STATUSES.map((status) => (
          <Link
            key={status}
            href={`/kyc?status=${status}`}
            aria-current={status === query.status ? 'true' : undefined}
          >
            {STATUS[status].label}
          </Link>
        ))}
      </nav>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Investor</th>
              <th scope="col">Type</th>
              <th scope="col">Provider’s result</th>
              <th scope="col">Sent</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <Link href={`/kyc/${item.id}`}>{item.fullName}</Link>
                  <br />
                  <span className="muted">{item.phone}</span>
                </td>
                <td>{INVESTOR_TYPE_LABELS[item.investorType]}</td>
                <td>
                  <span className={`badge ${RESULT[item.result].tone}`}>
                    {RESULT[item.result].label}
                  </span>
                </td>
                <td>{formatDateTime(item.submittedAt)}</td>
              </tr>
            ))}
            {page.items.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  Nothing here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {page.next && (
        <nav aria-label="Pages" className="filters">
          <Link href={`/kyc?status=${query.status}&after=${page.next}`}>Next page</Link>
        </nav>
      )}
    </>
  );
}
