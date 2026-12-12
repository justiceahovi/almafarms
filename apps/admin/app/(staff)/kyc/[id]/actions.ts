'use server';

import type { reviewKycSchema } from '@almafarms/shared';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

/** The API checks the role, the provider's result and whether the case is still open. */
export async function reviewCase(
  id: string,
  review: z.input<typeof reviewKycSchema>,
): Promise<ActionResult> {
  return attempt('/kyc', async () => {
    await api(`admin/kyc/${encodeURIComponent(id)}/review`, { method: 'POST', body: review });
  });
}
