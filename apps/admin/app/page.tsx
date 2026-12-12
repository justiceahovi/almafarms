import { redirect } from 'next/navigation';

// Becomes the dashboard once staff sign-in exists (Phase 1).
export default function Home() {
  redirect('/login');
}
