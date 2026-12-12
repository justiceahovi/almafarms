import type { Cycle } from '@almafarms/shared';
import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { CycleCard, NewCycle } from './cycle-forms';

export const metadata: Metadata = { title: 'Cycles' };

export default async function CyclesPage() {
  const cycles = await api<Cycle[]>('admin/cycles');
  return (
    <>
      <div>
        <h1>Cycles</h1>
        <p className="muted">
          People can invest while a cycle is open and today is within its dates. One cycle can be
          open at a time.
        </p>
      </div>
      {cycles.map((cycle) => (
        <CycleCard key={cycle.id} cycle={cycle} />
      ))}
      <NewCycle />
    </>
  );
}
