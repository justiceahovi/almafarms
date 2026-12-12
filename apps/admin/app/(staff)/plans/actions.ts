'use server';

import { parsePesewas, parseRate, planVersionSchema } from '@almafarms/shared';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

export async function savePlan(id: string, basedOn: number, form: FormData): Promise<ActionResult> {
  const amount = form.get('amount');
  const rate = form.get('rate');
  const input = planVersionSchema.safeParse({
    name: form.get('name'),
    amountPesewas: parsePesewas(typeof amount === 'string' ? amount : ''),
    terms: form.get('terms'),
    riskNotice: form.get('riskNotice'),
    returnBasisPoints: typeof rate === 'string' && rate.trim() ? parseRate(rate) : null,
    basedOn,
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/plans', async () => {
    const path = `admin/plans/${encodeURIComponent(id)}/versions`;
    await api(path, { method: 'POST', body: input.data });
  });
}

export async function setReturnsVisible(visible: boolean): Promise<ActionResult> {
  return attempt('/plans', async () => {
    await api('admin/returns', { method: 'POST', body: { visible } });
  });
}

export async function setPlanActive(id: string, active: boolean): Promise<ActionResult> {
  return attempt('/plans', async () => {
    await api(`admin/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: { active } });
  });
}
