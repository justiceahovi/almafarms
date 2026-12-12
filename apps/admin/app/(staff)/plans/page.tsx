import type { Plan } from '@almafarms/shared';
import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { PlanCard } from './plan-card';
import { ReturnsCard } from './returns-card';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage() {
  const [plans, { visible }] = await Promise.all([
    api<Plan[]>('admin/plans'),
    api<{ visible: boolean }>('admin/returns'),
  ]);
  return (
    <>
      <div>
        <h1>Plans</h1>
        <p className="muted">
          Every change is saved as a new version. People who already invested keep the version they
          agreed to.
        </p>
      </div>
      <ReturnsCard visible={visible} />
      {plans.map((plan) => (
        // A new version starts the form again from what was saved.
        <PlanCard key={`${plan.id}:${plan.version}`} plan={plan} />
      ))}
    </>
  );
}
