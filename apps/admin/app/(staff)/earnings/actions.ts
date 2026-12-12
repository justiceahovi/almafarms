'use server';

import { calculateEarningsSchema, parseRate } from '@almafarms/shared';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

// The API checks the role, the second person, the cycle and the rates.

const decide = (id: string, step: string, body: object): Promise<ActionResult> =>
  attempt('/earnings', async () => {
    await api(`admin/earnings/${encodeURIComponent(id)}/${step}`, { method: 'POST', body });
  });

export async function approveEarnings(id: string, note: string): Promise<ActionResult> {
  return decide(id, 'approve', { note });
}

export async function rejectEarnings(id: string, reason: string): Promise<ActionResult> {
  return decide(id, 'reject', { reason });
}

export async function calculateEarnings(cycleId: string, form: FormData): Promise<ActionResult> {
  const input = calculateEarningsSchema.safeParse({
    cycleId,
    // One field for each plan that was signed without a rate, named after its version.
    rates: [...form.entries()].map(([planVersionId, rate]) => ({
      planVersionId,
      returnBasisPoints: parseRate(typeof rate === 'string' ? rate : ''),
    })),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/earnings', async () => {
    const { id } = await api<{ id: string }>('admin/earnings', {
      method: 'POST',
      body: input.data,
    });
    redirect(`/earnings/${id}`);
  });
}
