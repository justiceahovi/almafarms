import type { KycOverview } from '@almafarms/shared';
import { expect, it } from 'vitest';
import { stepsDone } from './kyc';

it('asks a qualified investor for proof before the photos are done', () => {
  const uploadedAt = '2026-12-12T00:00:00.000Z';
  const overview = {
    profile: { fullName: 'Ama Mensah', annualIncomePesewas: null, investorType: 'retail' },
    documents: [
      { kind: 'ghana_card_front', uploadedAt },
      { kind: 'ghana_card_back', uploadedAt },
      { kind: 'selfie', uploadedAt },
    ],
  } as KycOverview;
  expect(stepsDone(overview)).toEqual({ details: true, income: false, photos: true });
  overview.profile.investorType = 'qualified';
  expect(stepsDone(overview).photos).toBe(false);
});
