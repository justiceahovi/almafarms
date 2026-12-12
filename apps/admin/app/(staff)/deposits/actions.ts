'use server';

import {
  type InvestorSummary,
  MAX_DOCUMENT_BYTES,
  parsePesewas,
  recordDepositSchema,
} from '@almafarms/shared';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

// The API checks the role, that the second person is someone else, and the state of the deposit.

const decide = (id: string, step: string, body: object): Promise<ActionResult> =>
  attempt('/deposits', async () => {
    await api(`admin/deposits/${encodeURIComponent(id)}/${step}`, { method: 'POST', body });
  });

export async function confirmDeposit(id: string, note: string): Promise<ActionResult> {
  return decide(id, 'confirm', { note });
}

export async function rejectDeposit(id: string, reason: string): Promise<ActionResult> {
  return decide(id, 'reject', { reason });
}

export async function matchDeposit(id: string, investorId: string): Promise<ActionResult> {
  return decide(id, 'match', { investorId });
}

export async function setReceiptAside(id: string, reason: string): Promise<ActionResult> {
  return attempt('/deposits', async () => {
    const path = `admin/receipts/${encodeURIComponent(id)}/set-aside`;
    await api(path, { method: 'POST', body: { reason } });
  });
}

export async function searchInvestors(q: string): Promise<InvestorSummary[]> {
  return q.trim().length < 2
    ? []
    : api<InvestorSummary[]>(`admin/investors?${new URLSearchParams({ q }).toString()}`);
}

export async function recordDeposit(form: FormData): Promise<ActionResult> {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' && value !== '' ? value : null;
  };
  const input = recordDepositSchema.safeParse({
    investorId: text('investorId'),
    amountPesewas: parsePesewas(text('amount') ?? ''),
    paidOn: text('paidOn') ?? '',
    payerName: text('payerName') ?? '',
    bankReference: text('bankReference') ?? '',
    receiptId: text('receiptId'),
  });
  // Checked before the file is sent, so a typing mistake leaves no stray receipt behind.
  if (!input.success) return { error: input.error.issues[0]?.message ?? 'Check the form' };
  const file = form.get('file');
  if (file instanceof File && file.size > MAX_DOCUMENT_BYTES) {
    return { error: 'This file is too large. Use one under 10 MB.' };
  }

  return attempt('/deposits', async () => {
    let { receiptId } = input.data;
    if (!receiptId && file instanceof File && file.size > 0) {
      receiptId = (await api<{ id: string }>('admin/receipts', { method: 'POST', file })).id;
    }
    const body = { ...input.data, receiptId };
    const { id } = await api<{ id: string }>('admin/deposits', { method: 'POST', body });
    redirect(`/deposits/${id}`);
  });
}
