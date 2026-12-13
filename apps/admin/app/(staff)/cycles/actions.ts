'use server';

import { cycleSchema, parsePesewas } from '@almafarms/shared';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

/** Creates a cycle when there is no id. The API checks the role and the dates. */
export async function saveCycle(id: string | null, form: FormData): Promise<ActionResult> {
  const target = form.get('target');
  const input = cycleSchema.safeParse({
    name: form.get('name'),
    opensOn: form.get('opensOn'),
    closesOn: form.get('closesOn'),
    endsOn: form.get('endsOn') || null,
    targetPesewas: parsePesewas(typeof target === 'string' ? target : ''),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/cycles', async () => {
    await api(id ? `admin/cycles/${encodeURIComponent(id)}` : 'admin/cycles', {
      method: id ? 'PATCH' : 'POST',
      body: input.data,
    });
  });
}

export async function setCycleStatus(id: string, status: 'open' | 'closed'): Promise<ActionResult> {
  return attempt('/cycles', async () => {
    const path = `admin/cycles/${encodeURIComponent(id)}/status`;
    await api(path, { method: 'POST', body: { status } });
  });
}
