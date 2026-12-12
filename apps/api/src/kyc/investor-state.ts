import type { KycStatus } from '@almafarms/shared';
import { conflict } from '../common/errors.js';
import type { KycCheck, Prisma } from '../generated/prisma/client.js';

/** The newest submission decides where the person stands. */
export const latestCheck = (db: Prisma.TransactionClient, userId: string) =>
  db.kycCheck.findFirst({ where: { userId }, orderBy: { id: 'desc' } });

/**
 * Makes changes to one investor wait for each other until the transaction ends, so details
 * cannot change while they are being sent or approved. `change` says what is about to be edited.
 */
export async function lockInvestor(
  db: Prisma.TransactionClient,
  userId: string,
  change: 'full' | 'contact' | 'review',
): Promise<KycCheck | null> {
  await db.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
  const check = await latestCheck(db, userId);
  if (change !== 'review') assertEditable(check?.status, change);
  return check;
}

function assertEditable(status: KycStatus | undefined, change: 'full' | 'contact'): void {
  if (status === 'pending') {
    throw conflict('kyc_pending', 'We are checking your details. You can change them afterwards.');
  }
  if (status === 'approved' && change === 'full') {
    throw conflict('kyc_approved', 'These details are verified. Contact support to change them.');
  }
}
