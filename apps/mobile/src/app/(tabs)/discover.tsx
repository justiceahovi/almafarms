import { CycleCard } from '@/components/cycle-card';
import { LoadState } from '@/components/load-state';
import { PlanRow } from '@/components/plan-row';
import { ReportRows } from '@/components/report-rows';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { planFit, returnText } from '@/lib/invest';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { type Investing, type Report, formatGhs } from '@almafarms/shared';
import { useRouter } from 'expo-router';

export default function DiscoverScreen() {
  const router = useRouter();
  const { data, error, reload } = useLoad<Investing>('me/investing');
  const reports = useLoad<Report[]>('me/reports');
  const [hidden] = useHiddenBalance();
  return (
    <Screen tab onRefresh={() => Promise.all([reload(), reports.reload()])}>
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
            {data.plans.map(({ id, name, amountPesewas, returnBasisPoints }) => (
              <PlanRow
                key={id}
                title={`${name}, ${formatGhs(amountPesewas)}`}
                detail={[
                  returnText({ returnBasisPoints }),
                  (!hidden && planFit(data.limits, amountPesewas)) || 'Fixed amount',
                ]
                  .filter(Boolean)
                  .join('\n')}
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
      {reports.data && reports.data.length > 0 && (
        <Card>
          <Heading>News from the farms</Heading>
          <ReportRows reports={reports.data.slice(0, 3)} />
          {reports.data.length > 3 && (
            <Button
              label="All reports"
              kind="link"
              onPress={() => {
                router.push('/reports');
              }}
            />
          )}
        </Card>
      )}
    </Screen>
  );
}
