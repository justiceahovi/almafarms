import { REPORT_STATUSES, type StaffReportPage, reportQuerySchema } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { STATUS } from './labels';

export const metadata: Metadata = { title: 'Reports' };

type Search = Record<string, string | string[] | undefined>;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = reportQuerySchema.safeParse(await searchParams).data ?? reportQuerySchema.parse({});
  const { status, after } = query;
  const page = await api<StaffReportPage>(
    `admin/reports?${new URLSearchParams({ status, ...(after && { after }) }).toString()}`,
  );
  const draft = status === 'draft';
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Reports</h1>
          <p className="muted">
            News from the farms. Every investor gets a message when one is published.
          </p>
        </div>
        <Link href="/reports/new" className="button">
          New report
        </Link>
      </div>
      <nav aria-label="Filter" className="filters">
        {REPORT_STATUSES.map((value) => (
          <Link
            key={value}
            href={`/reports?status=${value}`}
            aria-current={value === status ? 'true' : undefined}
          >
            {value === 'draft' ? 'Drafts' : STATUS[value].label}
            {value === 'draft' && page.drafts > 0 && ` (${page.drafts})`}
          </Link>
        ))}
      </nav>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Report</th>
              <th scope="col">Cycle</th>
              <th scope="col">{draft ? 'Written by' : 'Published by'}</th>
              <th scope="col">{draft ? 'Started' : 'Published'}</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((report) => (
              <tr key={report.id}>
                <td>
                  <Link href={`/reports/${report.id}`}>{report.title}</Link>
                </td>
                <td>{report.cycleName}</td>
                <td>{report.publishedBy ?? report.createdBy}</td>
                <td>{formatDateTime(report.publishedAt ?? report.createdAt)}</td>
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
          <Link href={`/reports?status=${status}&after=${page.next}`}>Next page</Link>
        </nav>
      )}
    </>
  );
}
