import { CycleCard } from '@/components/cycle-card';
import { LoadState } from '@/components/load-state';
import { TermsCard } from '@/components/terms-card';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { heldPlans, planFit, returnText } from '@/lib/invest';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { type Investing, type PlanTerms, formatGhs } from '@almafarms/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function PlanScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: plan, error, reload } = useLoad<PlanTerms>(`me/plans/${encodeURIComponent(id)}`);
  const { data: investing, ...more } = useLoad<Investing>('me/investing');
  const [hidden] = useHiddenBalance();
  const refresh = () => Promise.all([reload(), more.reload()]);

  if (!plan || !investing) {
    return (
      <Screen onRefresh={refresh}>
        <LoadState error={error ?? more.error} retry={refresh} />
      </Screen>
    );
  }
  const held = heldPlans(investing.investments).find(({ planId }) => planId === plan.id);
  const earns = returnText(plan);
  const fit = planFit(investing.limits, plan.amountPesewas);
  return (
    <Screen onRefresh={refresh}>
      <Title>{plan.name}</Title>
      <Card>
        <Heading>{formatGhs(plan.amountPesewas)}</Heading>
        {earns && <Body>{earns}</Body>}
        <Body muted>For each investment. The amount is fixed, and you can buy several.</Body>
        {!hidden && held && (
          <Body>
            You have {held.count} in this plan, {formatGhs(held.amountPesewas)} together.
          </Body>
        )}
        {!hidden && fit && <Body muted>{fit}</Body>}
      </Card>
      <CycleCard cycle={investing.cycle} />
      <TermsCard plan={plan} />
      {investing.limits && (
        <Button
          label={`Invest in ${plan.name}`}
          onPress={() => {
            router.push({ pathname: '/invest', params: { plan: plan.id } });
          }}
        />
      )}
      {investing.fullName === null && (
        <Button
          label="Verify your identity to invest"
          onPress={() => {
            router.push('/verify');
          }}
        />
      )}
    </Screen>
  );
}
