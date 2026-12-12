import { CycleCard } from '@/components/cycle-card';
import { LoadState } from '@/components/load-state';
import { PlanRow } from '@/components/plan-row';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { planFit } from '@/lib/invest';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { type Investing, formatGhs } from '@almafarms/shared';
import { useRouter } from 'expo-router';

export default function DiscoverScreen() {
  const router = useRouter();
  const { data, error, reload } = useLoad<Investing>('me/investing');
  const [hidden] = useHiddenBalance();
  return (
    <Screen tab onRefresh={reload}>
      <Title>Discover</Title>
      {!data && <LoadState error={error} retry={reload} />}
      {data && (
        <>
          <CycleCard cycle={data.cycle} />
          {data.fullName === null && (
            <Card>
              <Heading>Verify your identity first</Heading>
              <Body muted>You can invest once we have approved it.</Body>
              <Button
                label="Go to identity check"
                onPress={() => {
                  router.push('/verify');
                }}
              />
            </Card>
          )}
          <Card>
            <Heading>Plans</Heading>
            {data.plans.map(({ id, name, amountPesewas }) => (
              <PlanRow
                key={id}
                title={`${name}, ${formatGhs(amountPesewas)}`}
                detail={(!hidden && planFit(data.limits, amountPesewas)) || 'Fixed amount'}
                unitPesewas={amountPesewas}
                onPress={() => {
                  router.push({ pathname: '/plan/[id]', params: { id } });
                }}
              />
            ))}
            {data.plans.length === 0 && <Body muted>There are no plans right now.</Body>}
          </Card>
        </>
      )}
    </Screen>
  );
}
