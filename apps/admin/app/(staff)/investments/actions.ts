'use server';

import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

// The API checks the role, that the second person is someone else, and the state.

const post = (id: string, step: string, body: object): Promise<ActionResult> =>
  attempt('/investments', async () => {
    await api(`admin/investments/${encodeURIComponent(id)}/${step}`, { method: 'POST', body });
  });

export async function askToCancel(id: string, reason: string): Promise<ActionResult> {
  return post(id, 'cancellation', { reason });
}

export async function decideCancellation(
  id: string,
  approve: boolean,
  note: string,
): Promise<ActionResult> {
  return post(id, 'cancellation/decision', { approve, note });
}
