'use server';

import type { StaffInvite, StaffMember } from '@almafarms/shared';
import { api } from '@/lib/api';
import { type ActionResult, attempt } from '@/lib/attempt';

export interface StaffResult extends ActionResult {
  invite?: StaffInvite;
}

// The API checks that the person is a super admin. Nothing here is trusted.
const run = (work: () => Promise<StaffResult>): Promise<StaffResult> => attempt('/staff', work);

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
