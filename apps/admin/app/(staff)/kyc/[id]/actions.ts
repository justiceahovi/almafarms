'use server';

import type { reviewKycSchema } from '@almafarms/shared';
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import type { z } from 'zod';
import { ApiFailure, api } from '@/lib/api';

/** The API checks the role, the provider's result and whether the case is still open. */
export async function reviewCase(
  id: string,
  review: z.input<typeof reviewKycSchema>,
): Promise<{ error?: string }> {
  try {
    await api(`admin/kyc/${encodeURIComponent(id)}/review`, { method: 'POST', body: review });
    revalidatePath('/kyc', 'layout');
    return {};
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiFailure) return { error: error.message };
    console.error(error);
    return { error: 'We could not reach the server. Try again in a moment.' };
  }
}
