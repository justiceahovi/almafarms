'use server';

import { bankAccountSchema } from '@almafarms/shared';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

export async function saveBankAccount(form: FormData): Promise<ActionResult> {
  const input = bankAccountSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/bank-account', async () => {
    await api('admin/bank-account', { method: 'POST', body: input.data });
  });
}
