import type { DepositPage, WaitingReceipt } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FileLink } from '@/components/file-link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { setReceiptAside } from '../actions';
import styles from '../deposits.module.css';
import { ReasonForm } from '@/components/reason-form';
import { Tabs } from '../tabs';

export const metadata: Metadata = { title: 'Receipts' };

export default async function ReceiptsPage() {
  const [receipts, { waiting }] = await Promise.all([
    api<WaitingReceipt[]>('admin/receipts'),
    api<DepositPage>('admin/deposits'),
  ]);
  return (
    <>
      <div>
        <h1>Receipts from investors</h1>
        <p className="muted">
          A receipt is not proof of payment. Find the money on the bank statement, then record the
          deposit.
        </p>
      </div>
      <Tabs current="receipts" waiting={waiting} finance />
      <ul className={styles.receipts}>
        {receipts.map((receipt) => (
          <li key={receipt.id} className="card stack">
            <FileLink file={receipt} label={receipt.investor.fullName} />
            <p className="muted">
              {receipt.investor.depositReference}
              <br />
              Sent {formatDateTime(receipt.uploadedAt)}
            </p>
            <Link href={`/deposits/new?receipt=${receipt.id}`} className="button">
              Record this deposit
            </Link>
            <details>
              <summary>Not a receipt we can use?</summary>
              <ReasonForm
                action={setReceiptAside.bind(null, receipt.id)}
                label="Reason, sent to the investor"
                button="Set aside"
              />
            </details>
          </li>
        ))}
      </ul>
      {receipts.length === 0 && <p className="card muted">No receipts are waiting.</p>}
    </>
  );
}
