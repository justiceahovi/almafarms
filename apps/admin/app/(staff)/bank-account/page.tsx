import type { BankAccount } from '@almafarms/shared';
import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { BankAccountForm } from './bank-account-form';

export const metadata: Metadata = { title: 'Bank account' };

export default async function BankAccountPage() {
  const { account } = await api<{ account: BankAccount | null }>('admin/bank-account');
  return (
    <>
      <div>
        <h1>Bank account</h1>
        <p className="muted">Investors see this account in the app and send their money to it.</p>
      </div>
      {!account && (
        <p className="notice warn">
          No account is set yet. Until then, the app tells investors to wait before they send money.
        </p>
      )}
      <BankAccountForm account={account} />
    </>
  );
}
