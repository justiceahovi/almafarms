import { type InvestmentDetail, formatGhs, investmentNumber } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { Fact, Facts } from '@/components/facts';
import { FileLink } from '@/components/file-link';
import { ReasonForm } from '@/components/reason-form';
import { ApiFailure, api, currentStaff } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { askToCancel } from '../actions';
import { statusOf } from '../labels';
import { DecisionForm } from './decision-form';

export const metadata: Metadata = { title: 'Investment' };

async function load(id: string): Promise<InvestmentDetail> {
  try {
    return await api<InvestmentDetail>(`admin/investments/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiFailure && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

export default async function InvestmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [staff, investment] = await Promise.all([currentStaff(), load((await params).id)]);
  const { investor, cancellations } = investment;
  const status = statusOf(investment);
  const open = cancellations.find((item) => item.status === 'requested');
  const mayAsk = staff.role === 'ops' || staff.role === 'finance';
  return (
    <>
      <div>
        <Link href={`/investments?status=${open ? 'cancelling' : investment.status}`}>
          Back to investments
        </Link>
        <h1>{investmentNumber(investment.number)}</h1>
        <p>
          <span className={`badge ${status.tone}`}>{status.label}</span>
        </p>
      </div>
      <div className="columns">
        <section className="card stack" aria-labelledby="signed">
          <h2 id="signed">What was signed</h2>
          <Facts>
            <Fact name="Plan">
              {investment.planName}, version {investment.planVersion} of the terms
            </Fact>
            <Fact name="Amount">
              <strong>{formatGhs(investment.amountPesewas)}</strong>
            </Fact>
            <Fact name="Cycle">{investment.cycleName}</Fact>
            <Fact name="Signed as">{investment.signedName}</Fact>
            <Fact name="Signed on">{formatDateTime(investment.signedAt)}</Fact>
          </Facts>
          <FileLink file={investment.agreement} label="Signed agreement" />
        </section>

        <div className="stack">
          <section className="card stack" aria-labelledby="investor">
            <h2 id="investor">Investor</h2>
            <Facts>
              <Fact name="Name">{investor.fullName}</Fact>
              <Fact name="Deposit reference">{investor.depositReference}</Fact>
              <Fact name="Phone">{investor.phone}</Fact>
              <Fact name="Balance now, not invested">{formatGhs(investment.balancePesewas)}</Fact>
            </Facts>
            <Link href={`/investments?q=${encodeURIComponent(investor.depositReference)}`}>
              All investments of this investor
            </Link>
          </section>

          {open && (staff.role === 'finance' || staff.role === 'super_admin') && (
            <DecisionForm
              id={investment.id}
              amount={formatGhs(investment.amountPesewas)}
              reason={open.reason}
              canApprove={open.canApprove}
            />
          )}
          {open && staff.role === 'ops' && (
            <p className="notice warn">
              Waiting for Finance or a super admin to approve the cancellation.
            </p>
          )}
          {!open && investment.status === 'active' && mayAsk && (
            <details className="card">
              <summary>Cancel this investment</summary>
              <div className="stack">
                <p className="muted">
                  Someone else in Finance or a super admin has to approve it. Then the money goes
                  back to the investor’s balance.
                </p>
                <ReasonForm
                  action={askToCancel.bind(null, investment.id)}
                  label="Reason. The investor sees it when this is approved."
                  button="Ask for approval"
                />
              </div>
            </details>
          )}

          <section className="card stack" aria-labelledby="history">
            <h2 id="history">History</h2>
            <Facts>
              {cancellations.map((item) => (
                <Fragment key={item.id}>
                  {item.decidedAt && (
                    <Fact name={formatDateTime(item.decidedAt)}>
                      {item.decidedBy}{' '}
                      {item.status === 'approved'
                        ? 'approved the cancellation. The money went back to the balance.'
                        : 'declined the cancellation.'}
                      {item.note && ` “${item.note}”`}
                    </Fact>
                  )}
                  <Fact name={formatDateTime(item.requestedAt)}>
                    {item.requestedBy} asked to cancel it. “{item.reason}”
                  </Fact>
                </Fragment>
              ))}
              <Fact name={formatDateTime(investment.signedAt)}>
                {investor.fullName} signed the agreement and paid from the balance
              </Fact>
            </Facts>
          </section>
        </div>
      </div>
    </>
  );
}
