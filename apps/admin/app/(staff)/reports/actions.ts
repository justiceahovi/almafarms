'use server';

import { MAX_DOCUMENT_BYTES, reportEditSchema, reportSchema } from '@almafarms/shared';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

// The API checks the role, and that the report did not change since it was on the screen.

const post = (id: string, step: string, body: object): Promise<ActionResult> =>
  attempt('/reports', async () => {
    await api(`admin/reports/${encodeURIComponent(id)}/${step}`, { method: 'POST', body });
  });

export async function createReport(form: FormData): Promise<ActionResult> {
  const input = reportSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/reports', async () => {
    const { id } = await api<{ id: string }>('admin/reports', { method: 'POST', body: input.data });
    redirect(`/reports/${id}`);
  });
}

export async function saveReport(
  id: string,
  revision: number,
  form: FormData,
): Promise<ActionResult> {
  const input = reportEditSchema.safeParse({ ...Object.fromEntries(form), revision });
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  return attempt('/reports', async () => {
    await api(`admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: input.data });
  });
}

export async function addPdf(id: string, form: FormData): Promise<ActionResult> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose a PDF' };
  if (file.size > MAX_DOCUMENT_BYTES) {
    return { error: 'This file is too large. Use one under 10 MB.' };
  }
  return attempt('/reports', async () => {
    await api(`admin/reports/${encodeURIComponent(id)}/pdf`, { method: 'POST', file });
  });
}

export async function removePdf(id: string): Promise<ActionResult> {
  return post(id, 'pdf/remove', {});
}

export async function publishReport(id: string, revision: number): Promise<ActionResult> {
  return post(id, 'publish', { revision });
}

export async function withdrawReport(id: string, reason: string): Promise<ActionResult> {
  return post(id, 'withdraw', { reason });
}
