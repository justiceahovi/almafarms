import type { Metadata } from 'next';
import { FrontDoor } from '@/components/front-door';
import { InviteForm } from './invite-form';

export const metadata: Metadata = { title: 'Set up your account' };

export default function InvitePage() {
  return (
    <FrontDoor title="Set up your account">
      <InviteForm />
    </FrontDoor>
  );
}
