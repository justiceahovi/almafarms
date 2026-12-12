import { type EarningRunDetail, formatGhs, formatRate, investmentNumber } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ApproveForm } from '@/components/approve-form';
import { Fact, Facts } from '@/components/facts';
import { ReasonForm } from '@/components/reason-form';
import { apiOrNotFound } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { approveEarnings, rejectEarnings } from '../actions';
import { STATUS } from '../labels';

export const metadata: Metadata = { title: 'Earnings of a cycle' };

export default async function EarningsDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await apiOrNotFound<EarningRunDetail>(`admin/earnings/${encodeURIComponent(id)}`);
  const total = formatGhs(run.capitalPesewas + run.earningsPesewas);
  const waiting = run.status === 'calculated';
  return (
    <>
      <div>
        <Link href="/earnings">Back to earnings</Link>
        <h1>{run.cycleName}</h1>
        <p>
          <span className={`badge ${STATUS[run.status].tone}`}>{STATUS[run.status].label}</span>
        </p>
      </div>
      <div className="columns">
        <section className="card stack" aria-labelledby="totals">
          <h2 id="totals">Totals</h2>
          <Facts>
            <Fact name="Investors">{run.investors}</Fact>
            <Fact name="Investments">{run.investments}</Fact>
            <Fact name="Invested, goes back">{formatGhs(run.capitalPesewas)}</Fact>
            <Fact name="Earnings">
              <strong>{formatGhs(run.earningsPesewas)}</strong>
            </Fact>
            <Fact name="Together">{total}</Fact>
            <Fact name={formatDateTime(run.calculatedAt)}>{run.calculatedBy} calculated it</Fact>
            {run.decidedAt && (
              <Fact name={formatDateTime(run.decidedAt)}>
                {run.decidedBy} {run.status === 'approved' ? 'approved it.' : 'rejected it.'}
                {run.note && ` “${run.note}”`}
              </Fact>
            )}
          </Facts>
        </section>
        {waiting && (
          <div className="stack">
            {run.canApprove ? (
              <ApproveForm
                title="Your check"
                hint="This ends the cycle and tells every investor. It cannot be undone here."
                checks={[
                  'The percentages are what the board approved',
                  `The company can pay ${total}`,
                ]}
                button={`Approve and credit ${total}`}
                action={approveEarnings.bind(null, run.id)}
              />
            ) : (
              <p className="notice warn">
                You calculated this, so someone else has to approve it. That can be another Finance
                person or a super admin.
              </p>
            )}
            <details className="card">
              <summary>Reject this calculation</summary>
              <p className="muted">Finance can then calculate it again.</p>
              <ReasonForm
                action={rejectEarnings.bind(null, run.id)}
                label="Reason, for staff only"
                button="Reject"
              />
            </details>
          </div>
        )}
      </div>
      <h2>By plan</h2>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Return</th>
              <th scope="col">Investments</th>
              <th scope="col">Invested</th>
              <th scope="col">Earnings</th>
            </tr>
          </thead>
          <tbody>
            {run.plans.map((plan) => (
              <tr key={`${plan.planName}:${plan.version}:${plan.rateBasisPoints}`}>
                <td>
                  {plan.planName}
                  <br />
                  <span className="muted">Version {plan.version}</span>
                </td>
                <td>
                  {formatRate(plan.rateBasisPoints)}
                  {!plan.rateSigned && (
                    <>
                      <br />
                      <span className="badge warn">Entered by {run.calculatedBy}</span>
                    </>
                  )}
                </td>
                <td>{plan.investments}</td>
                <td>{formatGhs(plan.capitalPesewas)}</td>
                <td>{formatGhs(plan.earningsPesewas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>By investment</h2>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Investment</th>
              <th scope="col">Investor</th>
              <th scope="col">Plan</th>
              <th scope="col">Invested</th>
              <th scope="col">Return</th>
              <th scope="col">Earnings</th>
            </tr>
          </thead>
          <tbody>
            {run.lines.map((line) => (
              <tr key={line.investmentId}>
                <td>
                  <Link href={`/investments/${line.investmentId}`}>
                    {investmentNumber(line.number)}
                  </Link>
                </td>
                <td>{line.investorName}</td>
                <td>{line.planName}</td>
                <td>{formatGhs(line.capitalPesewas)}</td>
                <td>{formatRate(line.rateBasisPoints)}</td>
                <td>{formatGhs(line.earningsPesewas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {run.moreLines > 0 && (
        <p className="muted">And {run.moreLines} more. The totals above include them.</p>
      )}
    </>
  );
}
