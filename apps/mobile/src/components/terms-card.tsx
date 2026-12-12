import { returnText } from '@/lib/invest';
import type { PlanTerms } from '@almafarms/shared';
import { Body, Card, Heading, Notice } from './ui';

/** Everything that is signed for a plan, in full. */
export function TermsCard({ plan }: { plan: PlanTerms }) {
  const earns = returnText(plan);
  return (
    <Card>
      <Heading>{`Terms of the ${plan.name} plan`}</Heading>
      {earns && <Body>{earns}</Body>}
      <Body>{plan.terms}</Body>
      <Heading>The risks</Heading>
      <Notice tone="warn">{plan.riskNotice}</Notice>
    </Card>
  );
}
