import { z } from 'zod';
import { phoneSchema } from './accounts.js';

/** Turns "gha 123456789 0" or "GHA-123456789-0" into GHA-123456789-0, or null. */
export function normalizeGhanaCard(input: string): string | null {
  const match = /^GHA(\d{9})(\d)$/.exec(input.toUpperCase().replace(/[\s-]/g, ''));
  return match ? `GHA-${match[1]}-${match[2]}` : null;
}

export const ghanaCardSchema = z.string().transform((value, context) => {
  const card = normalizeGhanaCard(value);
  if (!card) {
    context.addIssue({ code: 'custom', message: 'Enter the number as GHA-000000000-0' });
    return z.NEVER;
  }
  return card;
});

/** Whole years between a YYYY-MM-DD date and today, in Ghana time (UTC). */
export function ageOn(dateOfBirth: string, today = new Date()): number {
  const [year = 0, month = 0, day = 0] = dateOfBirth.split('-').map(Number);
  const hadBirthday =
    today.getUTCMonth() + 1 > month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() >= day);
  return today.getUTCFullYear() - year - (hadBirthday ? 0 : 1);
}

const dateOfBirthSchema = z.iso
  .date('Enter a real date, as day/month/year')
  .refine((value) => ageOn(value) >= 18, 'You must be 18 or older to invest')
  .refine((value) => ageOn(value) <= 120, 'Check the year');

const words = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Use at most ${max} characters`);

export const SOURCES_OF_FUNDS = [
  'salary',
  'business',
  'savings',
  'farming',
  'property',
  'remittance',
  'gift',
  'other',
] as const;
export type SourceOfFunds = (typeof SOURCES_OF_FUNDS)[number];
export const SOURCE_OF_FUNDS_LABELS: Record<SourceOfFunds, string> = {
  salary: 'Salary',
  business: 'Business income',
  savings: 'Savings',
  farming: 'Farming',
  property: 'Rent or property',
  remittance: 'Money from family abroad',
  gift: 'Gift or inheritance',
  other: 'Other',
};

export const INVESTOR_TYPES = ['retail', 'qualified'] as const;
export type InvestorType = (typeof INVESTOR_TYPES)[number];
export const INVESTOR_TYPE_LABELS: Record<InvestorType, string> = {
  retail: 'Retail investor',
  qualified: 'Qualified investor',
};

/** Who you are. Fixed once the identity check is approved. */
const identityShape = {
  fullName: words(3, 120, 'Enter your name as on your Ghana Card').regex(
    /\S\s+\S/,
    'Enter your first and last name',
  ),
  dateOfBirth: dateOfBirthSchema,
};

/** Can still be changed after approval. */
const contactShape = {
  address: words(5, 250, 'Enter where you live'),
  occupation: words(2, 100, 'Enter your occupation'),
  nextOfKinName: words(3, 120, 'Enter a name'),
  nextOfKinRelationship: words(2, 50, 'Enter how you are related'),
  nextOfKinPhone: phoneSchema,
};

const pesewasSchema = (message: string) =>
  z.number(message).int(message).min(0, message).max(100_000_000_000, 'Check the amount');

export const contactDetailsSchema = z.object(contactShape);
export const personalDetailsSchema = z.object({ ...identityShape, ...contactShape });
export const incomeDetailsSchema = z.object({
  annualIncomePesewas: pesewasSchema('Enter your yearly income').min(1, 'Enter your yearly income'),
  /** Other crowdfunding in the last 12 months. Counts towards the 10% limit. */
  otherCrowdfundingPesewas: pesewasSchema('Enter an amount, or 0'),
  sourceOfFunds: z.enum(SOURCES_OF_FUNDS, 'Choose where the money comes from'),
  investorType: z.enum(INVESTOR_TYPES, 'Choose one'),
});
export const submitKycSchema = z.object({
  ghanaCardNumber: ghanaCardSchema,
  /** Agreement to the ID and face check. */
  consent: z.literal(true, 'Agree to the identity check to continue'),
});

export const DOCUMENT_KINDS = [
  'ghana_card_front',
  'ghana_card_back',
  'selfie',
  'qualified_proof',
] as const;
export const documentKindSchema = z.enum(DOCUMENT_KINDS);
export type DocumentKind = z.infer<typeof documentKindSchema>;
export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  ghana_card_front: 'Ghana Card, front',
  ghana_card_back: 'Ghana Card, back',
  selfie: 'Selfie',
  qualified_proof: 'Proof of qualified investor status',
};
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const requiredDocuments = (type: InvestorType | null): DocumentKind[] =>
  DOCUMENT_KINDS.filter((kind) => kind !== 'qualified_proof' || type === 'qualified');

export const KYC_STATUSES = ['pending', 'approved', 'rejected', 'more_info'] as const;
export const kycStatusSchema = z.enum(KYC_STATUSES);
export type KycStatus = z.infer<typeof kycStatusSchema>;

/** What the identity provider said. Staff decide, but cannot approve without `passed`. */
export type KycResult = 'waiting' | 'passed' | 'failed';

const reasonSchema = words(5, 500, 'Say why, so the investor knows what to do');
export const reviewKycSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve') }),
  z.object({ decision: z.literal('reject'), reason: reasonSchema }),
  z.object({ decision: z.literal('request_info'), reason: reasonSchema }),
]);
export const kycQueueQuerySchema = z.object({
  status: kycStatusSchema.default('pending'),
  after: z.uuid().optional(),
});

export interface InvestorProfile {
  fullName: string | null;
  dateOfBirth: string | null;
  address: string | null;
  occupation: string | null;
  nextOfKinName: string | null;
  nextOfKinRelationship: string | null;
  nextOfKinPhone: string | null;
  annualIncomePesewas: number | null;
  otherCrowdfundingPesewas: number | null;
  sourceOfFunds: SourceOfFunds | null;
  investorType: InvestorType | null;
}

export interface KycOverview {
  status: KycStatus | 'not_started';
  /** Shown to the investor when more is needed or the check was refused. */
  reason: string | null;
  submittedAt: string | null;
  profile: InvestorProfile;
  /** The newest of each kind that will go with the next submission, or went with the last. */
  documents: { kind: DocumentKind; uploadedAt: string }[];
  /** For example GHA-*******89-0. Only the last digits are ever sent back. */
  ghanaCardMasked: string | null;
  /** Quoted on bank transfers. Issued on approval. */
  depositReference: string | null;
}

export interface KycQueueItem {
  id: string;
  fullName: string;
  phone: string | null;
  investorType: InvestorType;
  result: KycResult;
  status: KycStatus;
  submittedAt: string;
}
export interface KycQueuePage {
  items: KycQueueItem[];
  /** Pass as `after` to get the next page. */
  next: string | null;
}

export interface KycCase extends KycQueueItem {
  email: string;
  profile: InvestorProfile;
  ghanaCardNumber: string;
  provider: string;
  /** What the provider checked, for example { idNumber: true, faceMatch: true }. */
  checks: Record<string, boolean>;
  documents: {
    id: string;
    kind: DocumentKind;
    contentType: string;
    /** Works for 5 minutes, for this staff member only. */
    link: string;
  }[];
  /** Another approved investor already uses this Ghana Card. */
  duplicateCard: boolean;
  depositReference: string | null;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** False when the investor has sent a newer one. */
  latest: boolean;
}

export const NOTIFICATION_KINDS = [
  'kyc_approved',
  'kyc_rejected',
  'kyc_more_info',
  'deposit_credited',
  'receipt_not_used',
  'investment_made',
  'investment_cancelled',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export interface Notification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}
export interface NotificationList {
  items: Notification[];
  unread: number;
}
