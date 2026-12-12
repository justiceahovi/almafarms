import { type AccountToCheck, type PayoutPage, sameName } from '@almafarms/shared';
import type { Metadata } from 'next';
import { Fact, Facts } from '@/components/facts';
import { ReasonForm } from '@/components/reason-form';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { rejectAccount } from '../actions';
import { Tabs } from '../tabs';
import { VerifyButton } from './verify-button';

export const metadata: Metadata = { title: 'Payout accounts' };

export default async function PayoutAccountsPage() {
  const [accounts, { waiting }] = await Promise.all([
    api<AccountToCheck[]>('admin/payout-accounts'),
    api<PayoutPage>('admin/payouts'),
  ]);
  return (
    <>
      <div>
        <h1>Payout accounts</h1>
        <p className="muted">
          Check that the account belongs to the investor, for example with the name that Mobile
          Money or the bank shows for the number. Payments only go to accounts approved here.
        </p>
      </div>
      <Tabs current="accounts" waiting={waiting} />
      <div className="columns">
        {accounts.map((account) => (
          <section key={account.id} className="card stack" aria-label={account.investor.fullName}>
            <h2>{account.investor.fullName}</h2>
            {!sameName(account.accountName, account.investor.fullName) && (
              <p className="notice warn">The name on the account is different.</p>
            )}
            <Facts>
              <Fact name="Name on the account">
                <strong>{account.accountName}</strong>
              </Fact>
              <Fact name={account.type === 'momo' ? 'Mobile Money' : 'Bank account'}>
                {account.provider}, {account.number}
              </Fact>
              <Fact name="Investor’s phone">{account.investor.phone}</Fact>
              <Fact name="Sent">{formatDateTime(account.createdAt)}</Fact>
              {account.current && (
                <Fact name="Takes the place of">
                  {account.current.accountName}, {account.current.provider},{' '}
                  {account.current.number}
                </Fact>
              )}
            </Facts>
            <VerifyButton id={account.id} />
            <details>
              <summary>Do not accept</summary>
              <ReasonForm
                action={rejectAccount.bind(null, account.id)}
                label="Reason. The investor reads it."
                button="Reject"
              />
            </details>
          </section>
        ))}
        {accounts.length === 0 && <p className="muted">No accounts to check.</p>}
      </div>
    </>
  );
}
