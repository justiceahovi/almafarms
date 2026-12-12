import type { StaffReportDetail } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fact, Facts } from '@/components/facts';
import { FileLink } from '@/components/file-link';
import { ReasonForm } from '@/components/reason-form';
import { api, apiOrNotFound } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { withdrawReport } from '../actions';
import { STATUS } from '../labels';
import type { CycleChoice } from '../report-fields';
import styles from '../reports.module.css';
import { DraftEditor } from './draft-editor';

export const metadata: Metadata = { title: 'Report' };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await apiOrNotFound<StaffReportDetail>(`admin/reports/${encodeURIComponent(id)}`);
  const { status } = report;
  return (
    <>
      <div>
        <Link href={`/reports?status=${status}`}>Back to reports</Link>
        <h1>{report.title}</h1>
        <p>
          <span className={`badge ${STATUS[status].tone}`}>{STATUS[status].label}</span>
        </p>
      </div>
      {status === 'draft' ? (
        <DraftEditor report={report} cycles={await api<CycleChoice[]>('admin/reports/cycles')} />
      ) : (
        <div className="columns">
          <section className="card stack" aria-labelledby="report">
            <h2 id="report">What investors read</h2>
            <p className={styles.body}>{report.body}</p>
            {report.pdf && <FileLink file={report.pdf} label="PDF of this report" />}
          </section>
          <div className="stack">
            <section className="card stack" aria-labelledby="history">
              <h2 id="history">History</h2>
              <Facts>
                <Fact name="Cycle">{report.cycleName}</Fact>
                {report.withdrawnAt && (
                  <Fact name={formatDateTime(report.withdrawnAt)}>
                    Withdrawn. “{report.withdrawReason}”
                  </Fact>
                )}
                {report.publishedAt && (
                  <Fact name={formatDateTime(report.publishedAt)}>
                    {report.publishedBy} published it
                    {status === 'published' &&
                      `. Message for ${report.investors} ${report.investors === 1 ? 'investor' : 'investors'}.`}
                  </Fact>
                )}
                <Fact name={formatDateTime(report.createdAt)}>{report.createdBy} wrote it</Fact>
              </Facts>
            </section>
            {status === 'published' && (
              <details className="card">
                <summary>Withdraw this report</summary>
                <div className="stack">
                  <p className="muted">
                    It disappears from the app, with the message about it. A message that is already
                    on a phone stays there. Staff can still read the report here.
                  </p>
                  <ReasonForm
                    action={withdrawReport.bind(null, report.id)}
                    label="Reason, for staff only"
                    button="Withdraw"
                  />
                </div>
              </details>
            )}
          </div>
        </div>
      )}
    </>
  );
}
