import type { StaffMember } from '@almafarms/shared';
import type { Metadata } from 'next';
import { api, currentStaff } from '@/lib/api';
import { StaffTable } from './staff-table';

export const metadata: Metadata = { title: 'Staff and roles' };

export default async function StaffPage() {
  const [account, members] = await Promise.all([currentStaff(), api<StaffMember[]>('admin/staff')]);
  return (
    <>
      <div>
        <h1>Staff and roles</h1>
        <p className="muted">
          Staff join by invite only, and always sign in with a password and a code.
        </p>
      </div>
      <StaffTable members={members} ownId={account.id} />
    </>
  );
}
