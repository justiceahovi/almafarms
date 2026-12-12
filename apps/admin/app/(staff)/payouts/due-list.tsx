import { type DuePage, formatGhs } from '@almafarms/shared';
import Link from 'next/link';
import { RecordForm } from './record-form';

/** Everyone with money in their balance. Finance records a payment right here. */
export function DueList({ page, finance }: { page: DuePage; finance: boolean }) {
  const { investors, pesewas } = page.total;
  return (
    <>
      <p>
        <strong>{formatGhs(pesewas)}</strong> in the balances of {investors}{' '}
        {investors === 1 ? 'investor' : 'investors'}. Money that is not paid out stays in the
        balance and can be invested in the next cycle.
      </p>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Investor</th>
              <th scope="col">Balance</th>
              <th scope="col">Payout account</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((due) => (
              <tr key={due.investor.id}>
                <td>
                  {due.investor.fullName}
                  <br />
                  <span className="muted">
                    {due.investor.depositReference}, {due.investor.phone}
                  </span>
                </td>
                <td>{formatGhs(due.balancePesewas)}</td>
                <td>
                  {due.account ? (
                    <>
                      {due.account.provider}, {due.account.number}
                      <br />
                      <span className="muted">{due.account.accountName}</span>
                      {finance && (
                        <details>
                          <summary>Record a payment</summary>
                          <RecordForm due={due} account={due.account} />
                        </details>
                      )}
                    </>
                  ) : (
                    <span className="muted">
                      None approved yet. The investor adds it in the app, under Profile.
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {page.items.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  Nobody has money in their balance.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {page.next && (
        <nav aria-label="Pages" className="filters">
          <Link href={`/payouts?after=${page.next}`}>Next page</Link>
        </nav>
      )}
    </>
  );
}
