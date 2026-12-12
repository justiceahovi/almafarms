import { type PayoutDetail, formatGhs, payoutNumber } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ApproveForm } from '@/components/approve-form';
import { Fact, Facts } from '@/components/facts';
import { ReasonForm } from '@/components/reason-form';
import { apiOrNotFound } from '@/lib/api';
import { formatDateTime, formatDay } from '@/lib/format';
import { approvePayout, rejectPayout } from '../actions';
import { STATUS } from '../labels';

export const metadata: Metadata = { title: 'Payment' };

export default async function PayoutDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const payout = await apiOrNotFound<PayoutDetail>(`admin/payouts/${encodeURIComponent(id)}`);
  const { investor, account, status } = payout;
  const amount = formatGhs(payout.amountPesewas);
  const waiting = status === 'recorded';
  return (
    <>
      <div>
        <Link href={`/payouts?status=${status}`}>Back to payouts</Link>
        <h1>{payoutNumber(payout.number)}</h1>
        <p>
          <span className={`badge ${STATUS[status].tone}`}>{STATUS[status].label}</span>
        </p>
      </div>
      <div className="columns">
        <section className="card stack" aria-labelledby="payment">
          <h2 id="payment">Payment</h2>
          <Facts>
            <Fact name="Amount">
              <strong>{amount}</strong>
            </Fact>
            <Fact name="Sent on">{formatDay(payout.paidOn)}</Fact>
            <Fact name="Transaction reference">{payout.reference}</Fact>
            <Fact name="Investor">
              {investor.fullName}, {investor.depositReference}
            </Fact>
            <Fact name="Paid to">
              {account.accountName}, {account.provider}, {account.number}
            </Fact>
            <Fact name="Left in their balance">{formatGhs(payout.balancePesewas)}</Fact>
          </Facts>
        </section>
        <div className="stack">
          {payout.canApprove && (
            <ApproveForm
              title="Your check"
              hint="Look at the bank or Mobile Money statement yourself."
              checks={[
                `${amount} left the company’s account on ${formatDay(payout.paidOn)}`,
                `It went to ${account.number}, ${account.provider}`,
                `The reference is ${payout.reference}`,
              ]}
              button={`Approve ${amount}`}
              action={approvePayout.bind(null, payout.id)}
            />
          )}
          {waiting && !payout.canApprove && (
            <p className="notice warn">
              You recorded this payment, so someone else has to approve it. That can be another
              Finance person or a super admin.
            </p>
          )}
          {waiting && (
            <details className="card">
              <summary>Reject this payment</summary>
              <p className="muted">
                Only when the money was not sent, or something here is wrong. {amount} goes back to
                the investor’s balance.
              </p>
              <ReasonForm
                action={rejectPayout.bind(null, payout.id)}
                label="Reason, for staff only"
                button="Reject"
              />
            </details>
          )}
          <section className="card stack" aria-labelledby="history">
            <h2 id="history">History</h2>
            <Facts>
              <Fact name={formatDateTime(payout.recordedAt)}>
                {payout.recordedBy} recorded the payment
              </Fact>
              {payout.decidedAt && (
                <Fact name={formatDateTime(payout.decidedAt)}>
                  {payout.decidedBy} {status === 'approved' ? 'approved it.' : 'rejected it.'}
                  {payout.note && ` “${payout.note}”`}
                </Fact>
              )}
            </Facts>
          </section>
        </div>
      </div>
    </>
  );
}
