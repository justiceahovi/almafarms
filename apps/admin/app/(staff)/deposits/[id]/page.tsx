import { type DepositDetail, depositNumber, formatGhs } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fact, Facts } from '@/components/facts';
import { FileLink } from '@/components/file-link';
import { ApiFailure, api, currentStaff } from '@/lib/api';
import { formatDateTime, formatDay } from '@/lib/format';
import { rejectDeposit } from '../actions';
import { STATUS } from '../labels';
import { ReasonForm } from '@/components/reason-form';
import { ConfirmForm } from './confirm-form';
import { MatchForm } from './match-form';

export const metadata: Metadata = { title: 'Deposit' };

async function load(id: string): Promise<DepositDetail> {
  try {
    return await api<DepositDetail>(`admin/deposits/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiFailure && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

export default async function DepositDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [staff, deposit] = await Promise.all([currentStaff(), load((await params).id)]);
  const { investor, status, balancePesewas } = deposit;
  const waiting = status === 'recorded' || status === 'unmatched';
  return (
    <>
      <div>
        <Link href={`/deposits?status=${status}`}>Back to deposits</Link>
        <h1>{depositNumber(deposit.number)}</h1>
        <p>
          <span className={`badge ${STATUS[status].tone}`}>{STATUS[status].label}</span>
        </p>
      </div>
      <div className="columns">
        <section className="card stack" aria-labelledby="recorded">
          <h2 id="recorded">What was recorded</h2>
          <Facts>
            <Fact name="Amount">
              <strong>{formatGhs(deposit.amountPesewas)}</strong>
            </Fact>
            <Fact name="Date on the bank statement">{formatDay(deposit.paidOn)}</Fact>
            <Fact name="Name of the payer">{deposit.payerName}</Fact>
            <Fact name="Bank reference">{deposit.bankReference}</Fact>
          </Facts>
          {deposit.receipt ? (
            <FileLink file={deposit.receipt} label="Receipt" />
          ) : (
            <p className="muted">No receipt was added.</p>
          )}
        </section>

        <div className="stack">
          <section className="card stack" aria-labelledby="investor">
            <h2 id="investor">Investor</h2>
            {investor ? (
              <Facts>
                <Fact name="Name">{investor.fullName}</Fact>
                <Fact name="Deposit reference">{investor.depositReference}</Fact>
                <Fact name="Phone">{investor.phone}</Fact>
                <Fact name="Balance now">{formatGhs(balancePesewas ?? 0)}</Fact>
                {status === 'recorded' && (
                  <Fact name="Balance after confirming">
                    {formatGhs((balancePesewas ?? 0) + deposit.amountPesewas)}
                  </Fact>
                )}
              </Facts>
            ) : (
              <p className="muted">Nobody yet.</p>
            )}
            {status === 'unmatched' && staff.role === 'finance' && <MatchForm id={deposit.id} />}
          </section>

          {deposit.canConfirm && <ConfirmForm deposit={deposit} />}
          {status === 'recorded' && !deposit.canConfirm && (
            <p className="notice warn">
              You entered this deposit, so someone else has to confirm it. That can be another
              Finance person or a super admin.
            </p>
          )}
          {waiting && (
            <details className="card">
              <summary>Reject this deposit</summary>
              <ReasonForm
                action={rejectDeposit.bind(null, deposit.id)}
                label="Reason, for staff only"
                button="Reject"
              />
            </details>
          )}

          <section className="card stack" aria-labelledby="history">
            <h2 id="history">History</h2>
            <Facts>
              <Fact name={formatDateTime(deposit.recordedAt)}>
                {deposit.recordedBy} recorded the deposit
              </Fact>
              {deposit.matchedAt && (
                <Fact name={formatDateTime(deposit.matchedAt)}>
                  {deposit.matchedBy} matched it to the investor
                </Fact>
              )}
              {deposit.decidedAt && (
                <Fact name={formatDateTime(deposit.decidedAt)}>
                  {deposit.decidedBy}{' '}
                  {status === 'confirmed'
                    ? 'confirmed it. The balance was credited.'
                    : 'rejected it.'}
                  {deposit.note && ` “${deposit.note}”`}
                </Fact>
              )}
            </Facts>
          </section>
        </div>
      </div>
    </>
  );
}
