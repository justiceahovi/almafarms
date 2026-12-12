import type { Metadata } from 'next';
import { FrontDoor } from '@/components/front-door';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <FrontDoor title="Staff sign-in">
      <LoginForm />
    </FrontDoor>
  );
}
