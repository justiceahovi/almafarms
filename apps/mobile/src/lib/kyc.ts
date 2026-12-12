import { type KycOverview, requiredDocuments } from '@almafarms/shared';

export type Tone = 'good' | 'warn' | 'bad';

/** What each status is called, and what the person should do. */
export const KYC_TEXT: Record<
  KycOverview['status'],
  { label: string; tone: Tone; message: string; action: string | null }
> = {
  not_started: {
    label: 'Not verified',
    tone: 'warn',
    message: 'Verify your identity before you can invest. It takes about 5 minutes.',
    action: 'Verify identity',
  },
  pending: {
    label: 'In review',
    tone: 'warn',
    message: 'We are checking your details. Most checks finish within 1 working day.',
    action: null,
  },
  approved: {
    label: 'Verified',
    tone: 'good',
    message: 'Your identity is verified.',
    action: null,
  },
  more_info: {
    label: 'We need something more',
    tone: 'warn',
    message: 'Change what is needed, then send it again.',
    action: 'Continue',
  },
  rejected: {
    label: 'Not approved',
    tone: 'bad',
    message: 'You can correct your details and send them again.',
    action: 'Review your details',
  },
};

/** Which steps are filled in. The server checks the same before it accepts them. */
export function stepsDone({ profile, documents }: KycOverview) {
  const kinds = new Set(documents.map(({ kind }) => kind));
  return {
    details: profile.fullName !== null,
    income: profile.annualIncomePesewas !== null,
    photos: requiredDocuments(profile.investorType).every((kind) => kinds.has(kind)),
  };
}
