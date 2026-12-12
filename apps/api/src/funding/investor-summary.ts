import type { InvestorSummary } from '@almafarms/shared';
import type { Prisma, User } from '../generated/prisma/client.js';

/** An investor as staff see them next to their money. */
export const toInvestor = (
  user: Prisma.UserGetPayload<{ include: { profile: true } }>,
): InvestorSummary => ({
  id: user.id,
  fullName: user.profile?.fullName ?? user.email,
  phone: user.phone,
  depositReference: user.profile?.depositReference ?? '',
});

export const nameOf = (staff: User): string => staff.name ?? staff.email;

/** By name, phone or deposit reference. Only people who may send money. */
export function investorsMatching(q: string): Prisma.UserWhereInput {
  // Numbers are stored as +233 and then what follows the first 0, also when only part is typed.
  const phone = q.replace(/[\s-]/g, '').replace(/^(\+?233|0)/, '');
  return {
    role: 'investor',
    profile: { depositReference: { not: null } },
    OR: [
      { profile: { fullName: { contains: q, mode: 'insensitive' } } },
      { profile: { depositReference: { contains: q, mode: 'insensitive' } } },
      ...(/^\d{3,}$/.test(phone) ? [{ phone: { contains: phone } }] : []),
    ],
  };
}
