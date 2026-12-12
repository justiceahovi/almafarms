'use server';

import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

const post = (id: string, step: string, body: object): Promise<ActionResult> =>
  attempt('/support', async () => {
    await api(`admin/support/${encodeURIComponent(id)}/${step}`, { method: 'POST', body });
  });

/** `seen` is the newest message on the screen, so nobody answers past one they have not read. */
export async function answer(
  id: string,
  seen: string,
  body: string,
  close: boolean,
): Promise<ActionResult> {
  return post(id, 'answer', { body, close, seen });
}

export async function closeTicket(id: string, seen: string): Promise<ActionResult> {
  return post(id, 'close', { seen });
}
