import type { AuditEntry, AuditPage } from '@almafarms/shared';
import { auditQuerySchema, formatGhs } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import styles from './audit.module.css';

export const metadata: Metadata = { title: 'Audit log' };

const GROUPS = [
  { value: '', label: 'Everything' },
  { value: 'auth.', label: 'Sign-in and accounts' },
  { value: 'staff.', label: 'Staff and roles' },
  { value: 'profile.', label: 'Investor details' },
  { value: 'kyc.', label: 'Identity checks' },
  { value: 'deposit.', label: 'Deposits' },
  { value: 'investment.', label: 'Investments' },
  { value: 'earnings.', label: 'Earnings' },
  { value: 'payout.', label: 'Payouts' },
  { value: 'report.', label: 'Reports' },
  { value: 'support.', label: 'Support' },
  { value: 'cycle.', label: 'Cycles' },
  { value: 'plan.', label: 'Plans' },
  { value: 'settings.', label: 'Settings' },
];

const LABELS: Record<string, string> = {
  'auth.signed_up': 'Created an investor account',
  'auth.signed_in': 'Signed in',
  'auth.sign_in_failed': 'Failed sign-in, wrong password',
  'auth.two_factor_failed': 'Failed sign-in, wrong code',
  'auth.signed_out': 'Signed out',
  'auth.signed_out_everywhere': 'Signed out of all devices',
  'auth.password_changed': 'Changed password',
  'auth.password_reset': 'Reset password',
  'auth.refresh_token_reused': 'Session ended, possible stolen token',
  'staff.invited': 'Invited to the team',
  'staff.invite_accepted': 'Accepted the invite',
  'staff.updated': 'Role or status changed',
  'staff.access_reset': 'Access reset, new link made',
  'profile.updated': 'Changed their details',
  'kyc.document_uploaded': 'Uploaded a document',
  'kyc.submitted': 'Sent identity check',
  'kyc.result_received': 'Identity provider answered',
  'kyc.case_viewed': 'Opened identity check',
  'kyc.document_viewed': 'Opened a document',
  'kyc.approved': 'Approved identity',
  'kyc.rejected': 'Rejected identity',
  'kyc.more_info': 'Asked for more information',
  'deposit.receipt_uploaded': 'Uploaded a receipt',
  'deposit.receipt_viewed': 'Opened a receipt',
  'deposit.receipt_set_aside': 'Set a receipt aside',
  'deposit.recorded': 'Recorded a deposit',
  'deposit.matched': 'Matched a deposit to an investor',
  'deposit.confirmed': 'Confirmed a deposit, balance credited',
  'deposit.rejected': 'Rejected a deposit',
  'investment.made': 'Signed and paid for investments',
  'investment.agreement_viewed': 'Opened an agreement',
  'investment.cancellation_requested': 'Asked to cancel an investment',
  'investment.cancellation_declined': 'Declined a cancellation',
  'investment.cancelled': 'Cancelled an investment, money back in the balance',
  'earnings.calculated': 'Calculated the earnings of a cycle',
  'earnings.approved': 'Approved earnings, balances credited and cycle settled',
  'earnings.rejected': 'Rejected a calculation of earnings',
  'payout.account_added': 'Asked to be paid on a new account',
  'payout.account_verified': 'Approved a payout account',
  'payout.account_rejected': 'Rejected a payout account',
  'payout.recorded': 'Recorded a payment to an investor',
  'payout.approved': 'Approved a payment to an investor',
  'payout.rejected': 'Rejected a payment, money back in the balance',
  'report.created': 'Wrote a report, as a draft',
  'report.updated': 'Changed a draft report',
  'report.pdf_added': 'Added a PDF to a draft report',
  'report.pdf_removed': 'Removed the PDF of a draft report',
  'report.published': 'Published a report',
  'report.withdrawn': 'Withdrew a report',
  'support.asked': 'Sent a question or complaint',
  'support.investor_wrote': 'Wrote back to support',
  'support.answered': 'Answered an investor',
  'support.closed': 'Closed a question or complaint',
  'cycle.created': 'Created a cycle',
  'cycle.updated': 'Changed a cycle',
  'cycle.opened': 'Opened a cycle',
  'cycle.closed': 'Closed a cycle',
  'plan.updated': 'Changed a plan, new version',
  'plan.activated': 'Made a plan available',
  'plan.deactivated': 'Made a plan unavailable',
  'settings.bank_account_changed': 'Changed the company bank account',
  'settings.returns_shown': 'Showed returns to investors',
  'settings.returns_hidden': 'Hid returns from investors',
  'request.unlabelled': 'Change without a description',
};

type Search = Record<string, string | string[] | undefined>;

export default async function AuditPageView({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = await searchParams;
  // A hand-edited address falls back to the first page instead of an error.
  const query = auditQuerySchema.safeParse(
    Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== '')),
  ).data ?? { limit: 50 };

  const link = (changes: Partial<typeof query>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...query, ...changes })) {
      if (value && key !== 'limit') params.set(key, String(value));
    }
    return params.size > 0 ? `/audit?${params.toString()}` : '/audit';
  };
  const params = new URLSearchParams(link({}).split('?')[1]);
  const page = await api<AuditPage>(`admin/audit-log?${params.toString()}`);
  const person = query.actorId ?? query.entityId;

  return (
    <>
      <div>
        <h1>Audit log</h1>
        <p className="muted">
          Every change, who made it and from where. Entries cannot be edited or removed. Times are
          in Ghana time.
        </p>
      </div>
      <nav aria-label="Filter" className="filters">
        {GROUPS.map((group) => (
          <Link
            key={group.value}
            href={link({ action: group.value, before: undefined })}
            aria-current={(query.action ?? '') === group.value ? 'true' : undefined}
          >
            {group.label}
          </Link>
        ))}
        {person && (
          <Link href={link({ actorId: undefined, entityId: undefined, before: undefined })}>
            Show everyone
          </Link>
        )}
      </nav>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Done by</th>
              <th scope="col">What happened</th>
              <th scope="col">About</th>
              <th scope="col">Details</th>
              <th scope="col">IP address</th>
            </tr>
          </thead>
          <tbody>
            {page.entries.map((entry) => (
              <tr key={entry.id}>
                <td className={styles.time}>{formatDateTime(entry.at)}</td>
                <td>
                  {entry.actor ? (
                    <Link href={link({ actorId: entry.actor.id, before: undefined })}>
                      {entry.actor.name ?? entry.actor.email}
                    </Link>
                  ) : (
                    <span className="muted">
                      {entry.action === 'kyc.result_received'
                        ? 'Identity provider'
                        : entry.ip
                          ? 'Not signed in'
                          : 'Server command'}
                    </span>
                  )}
                </td>
                <td>{LABELS[entry.action] ?? entry.action}</td>
                <td>
                  {entry.entityName && entry.entityId ? (
                    <Link href={link({ entityId: entry.entityId, before: undefined })}>
                      {entry.entityName}
                    </Link>
                  ) : (
                    (entry.entityId ?? <span className="muted">Unknown account</span>)
                  )}
                </td>
                <td>
                  <Details entry={entry} />
                </td>
                <td>{entry.ip}</td>
              </tr>
            ))}
            {page.entries.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nothing here yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pages" className="filters">
        {query.before && <Link href={link({ before: undefined })}>Newest</Link>}
        {page.next && <Link href={link({ before: page.next })}>Older</Link>}
      </nav>
    </>
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Money is stored as a whole number of pesewas, in fields that say so. */
const show = (value: unknown, key = ''): string =>
  key.endsWith('Pesewas') && typeof value === 'number'
    ? formatGhs(value)
    : typeof value === 'string'
      ? value
      : (JSON.stringify(value) ?? 'none');

/** One line per field: "role: ops to finance". Fields that did not change are left out. */
function Details({ entry }: { entry: AuditEntry }) {
  const before = isRecord(entry.before) ? entry.before : {};
  const after = isRecord(entry.after) ? entry.after : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => show(before[key]) !== show(after[key]),
  );
  return (
    <ul className={styles.details}>
      {keys.map((key) => (
        <li key={key}>
          <span className="muted">{key.replace(/Pesewas$/, '')}:</span>{' '}
          {key in before ? (
            <>
              {show(before[key], key)} <span className="muted">to</span> {show(after[key], key)}
            </>
          ) : (
            show(after[key], key)
          )}
        </li>
      ))}
    </ul>
  );
}
