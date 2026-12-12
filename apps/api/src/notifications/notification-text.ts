import { type NotificationKind, formatGhs } from '@almafarms/shared';

export type Payload = Partial<
  Record<
    'reason' | 'depositReference' | 'account' | 'investment' | 'subject' | 'cycle' | 'closesOn',
    string
  > &
    Record<'amountPesewas' | 'balancePesewas' | 'capitalPesewas' | 'count', number>
>;

interface Text {
  title: string;
  body: string;
  /**
   * What a locked phone or an email may show instead of the body. Amounts and reasons stay in the
   * app: others can see a phone's screen, and nobody has proved that the email address is theirs.
   */
  outside?: string;
}

const OPEN_THE_APP = 'Open the Almafarms app to read it.';

const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const formatDay = (day: string): string => DAY.format(new Date(day));

const TEXT: Record<NotificationKind, (payload: Payload) => Text> = {
  kyc_approved: ({ depositReference }) => ({
    title: 'Your identity is verified',
    body: `Your deposit reference is ${depositReference ?? ''}. Quote it on every bank transfer.`,
  }),
  kyc_rejected: ({ reason }) => ({
    title: 'We could not verify your identity',
    body: reason ?? '',
  }),
  kyc_more_info: ({ reason }) => ({
    title: 'We need something more from you',
    body: reason ?? '',
  }),
  deposit_credited: ({ amountPesewas = 0, balancePesewas = 0 }) => ({
    title: 'Deposit credited',
    body: `${formatGhs(amountPesewas)} was added. Your balance is ${formatGhs(balancePesewas)}.`,
  }),
  receipt_not_used: ({ reason }) => ({
    title: 'We could not use your receipt',
    body: reason ?? '',
  }),
  investment_made: ({ count = 1, amountPesewas = 0, balancePesewas = 0 }) => ({
    title: count === 1 ? 'Your investment is active' : `Your ${count} investments are active`,
    body: `You invested ${formatGhs(amountPesewas)}. Your balance is ${formatGhs(balancePesewas)}.`,
  }),
  investment_cancelled: ({ investment = '', amountPesewas = 0, reason = '' }) => ({
    title: `Investment ${investment} was cancelled`,
    body: `${formatGhs(amountPesewas)} is back in your balance. Reason: ${reason}`,
  }),
  report_published: ({ subject = '' }) => ({
    title: 'New farm report',
    body: subject,
    outside: subject,
  }),
  support_reply: ({ subject = '' }) => ({
    title: 'We have answered you',
    body: `About: ${subject}`,
  }),
  balance_waiting: ({ cycle = '', closesOn = '', balancePesewas = 0 }) => ({
    title: 'Your balance is not invested yet',
    body: `You have ${formatGhs(balancePesewas)} ready. ${cycle} is open until ${formatDay(closesOn)}.`,
    outside: `${cycle} is open until ${formatDay(closesOn)}.`,
  }),
  cycle_closing: ({ cycle = '', closesOn = '', balancePesewas = 0 }) => ({
    title: `${cycle} closes soon`,
    body: `The last day to invest is ${formatDay(closesOn)}. Your balance is ${formatGhs(balancePesewas)}.`,
    outside: `The last day to invest is ${formatDay(closesOn)}.`,
  }),
  earnings_paid: ({ cycle = '', capitalPesewas = 0, amountPesewas = 0, balancePesewas = 0 }) => ({
    title: `${cycle} has ended`,
    body: `You got back ${formatGhs(capitalPesewas)} and earned ${formatGhs(amountPesewas)}. Your balance is ${formatGhs(balancePesewas)}.`,
  }),
  payout_sent: ({ amountPesewas = 0, account = '' }) => ({
    title: 'We have paid you',
    body: `${formatGhs(amountPesewas)} was sent to ${account}.`,
  }),
  payout_account_added: ({ account = '' }) => ({
    title: 'New payout account',
    body: `You asked us to pay you on ${account}. We check it first. If this was not you, change your password and write to us.`,
    outside:
      'Someone asked us to pay you on a new account. If this was not you, change your password and write to us in the app.',
  }),
  payout_account_verified: ({ account = '' }) => ({
    title: 'Your payout account is ready',
    body: `From now on we pay you on ${account}.`,
  }),
  payout_account_rejected: ({ reason = '' }) => ({
    title: 'We could not accept your payout account',
    body: reason,
  }),
};

export function textOf(kind: string, payload: unknown): Required<Text> {
  return { outside: OPEN_THE_APP, ...TEXT[kind as NotificationKind](payload as Payload) };
}

/** Worth an email too. The rest only goes to the app and the phone. */
export const EMAILED: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  'kyc_approved',
  'kyc_rejected',
  'kyc_more_info',
  'deposit_credited',
  'investment_made',
  'investment_cancelled',
  'support_reply',
  'earnings_paid',
  'payout_sent',
  'payout_account_added',
  'payout_account_verified',
  'payout_account_rejected',
]);
