'use server';

import { parsePesewas, recordPayoutSchema } from '@almafarms/shared';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

// The API checks the role, the second person, the account and the balance.

const post = (path: string, body: object): Promise<ActionResult> =>
  attempt('/payouts', async () => {
    await api(`admin/${path}`, { method: 'POST', body });
  });

export async function approvePayout(id: string, note: string): Promise<ActionResult> {
  return post(`payouts/${encodeURIComponent(id)}/approve`, { note });
}

export async function rejectPayout(id: string, reason: string): Promise<ActionResult> {
  return post(`payouts/${encodeURIComponent(id)}/reject`, { reason });
}

export async function verifyAccount(id: string): Promise<ActionResult> {
  return post(`payout-accounts/${encodeURIComponent(id)}/verify`, {});
}

export async function rejectAccount(id: string, reason: string): Promise<ActionResult> {
  return post(`payout-accounts/${encodeURIComponent(id)}/reject`, { reason });
}

export async function recordPayout(
  investorId: string,
  accountId: string,
  form: FormData,
): Promise<ActionResult> {
  const amount = form.get('amount');
  const input = recordPayoutSchema.safeParse({
    investorId,
    accountId,
    amountPesewas: parsePesewas(typeof amount === 'string' ? amount : ''),
    paidOn: form.get('paidOn'),
    reference: form.get('reference'),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/payouts', async () => {
    const { id } = await api<{ id: string }>('admin/payouts', {
      method: 'POST',
      body: input.data,
    });
    redirect(`/payouts/${id}`);
  });
}
