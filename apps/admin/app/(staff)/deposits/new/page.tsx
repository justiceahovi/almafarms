import type { WaitingReceipt } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { RecordForm } from './record-form';

export const metadata: Metadata = { title: 'Record a deposit' };

type Search = Record<string, string | string[] | undefined>;

export default async function NewDepositPage({ searchParams }: { searchParams: Promise<Search> }) {
  const receipts = await api<WaitingReceipt[]>('admin/receipts');
  const { receipt } = await searchParams;
  const chosen = receipts.find(({ id }) => id === receipt) ?? null;
  return (
    <>
      <div>
        <Link href="/deposits">Back to deposits</Link>
        <h1>Record a deposit</h1>
        <p className="muted">
          Copy the line from the bank statement. A second person checks it before the money is
          credited.
        </p>
      </div>
      <RecordForm receipts={receipts} chosen={chosen} />
    </>
  );
}
