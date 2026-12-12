import type { Metadata } from 'next';
import { currentStaff } from '@/lib/api';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  const { name } = await currentStaff();
  return (
    <>
      <h1>Welcome, {name}</h1>
      <p className="muted">Money in, pending checks and cycles appear here as they are built.</p>
    </>
  );
}
