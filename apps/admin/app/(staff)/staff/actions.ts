'use server';

import type { StaffInvite, StaffMember } from '@almafarms/shared';
import { unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ApiFailure, api } from '@/lib/api';

export interface StaffResult {
  error?: string;
  invite?: StaffInvite;
}

// The API checks that the person is a super admin. Nothing here is trusted.
async function run(work: () => Promise<StaffResult>): Promise<StaffResult> {
  try {
    const result = await work();
    revalidatePath('/staff');
    return result;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiFailure) return { error: error.message };
    console.error(error);
    return { error: 'We could not reach the server. Try again in a moment.' };
  }
}

export async function inviteStaff(_: StaffResult, form: FormData): Promise<StaffResult> {
  return run(async () => ({
    invite: await api<StaffInvite>('admin/staff', {
      method: 'POST',
      body: { name: form.get('name'), email: form.get('email'), role: form.get('role') },
    }),
  }));
}

export async function updateStaff(
  id: string,
  change: Partial<Pick<StaffMember, 'role' | 'status'>>,
): Promise<StaffResult> {
  return run(async () => {
    await api(`admin/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: change });
    return {};
  });
}

export async function resetAccess(id: string): Promise<StaffResult> {
  return run(async () => ({
    invite: await api<StaffInvite>(`admin/staff/${encodeURIComponent(id)}/reset-access`, {
      method: 'POST',
      body: {},
    }),
  }));
}
