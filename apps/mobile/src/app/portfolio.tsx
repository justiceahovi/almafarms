import { InvestmentRows } from '@/components/investment-rows';
import { LoadState } from '@/components/load-state';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { byCycle, heldPlans, totalInvested } from '@/lib/invest';
import { openFile } from '@/lib/open-file';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import { type Investing, formatGhs } from '@almafarms/shared';
import { useRouter } from 'expo-router';

export default function PortfolioScreen() {
  const router = useRouter();
  const { data, error: loadError, reload } = useLoad<Investing>('me/investing');
  const { error, submit } = useSubmit();
  const [hidden] = useHiddenBalance();

  if (!data) {
    return (
      <Screen>
        <Title>Portfolio</Title>
        <LoadState error={loadError} retry={reload} />
      </Screen>
    );
  }
  const { investments } = data;
  const count = heldPlans(investments).reduce((sum, held) => sum + held.count, 0);
  return (
    <Screen onRefresh={reload}>
      <Title>Portfolio</Title>
      <Card>
        <Body muted>Invested now</Body>
        <Heading>{hidden ? 'Amount hidden' : formatGhs(totalInvested(investments))}</Heading>
        <Body muted>{count === 1 ? '1 active investment' : `${count} active investments`}</Body>
      </Card>
      {error && <Notice tone="bad">{error}</Notice>}
      {byCycle(investments).map(([name, items]) => (
        <Card key={name}>
          <Heading>{name}</Heading>
          <InvestmentRows
            investments={items}
            hidden={hidden}
            onPress={({ id }) => void submit(() => openFile(`me/investments/${id}/agreement`))}
          />
        </Card>
      ))}
      {investments.length > 0 ? (
        <Body muted>
          Tap an investment to open its signed agreement. It is also the receipt for your payment.
        </Body>
      ) : (
        <Button
          label="Look at the plans"
          onPress={() => {
            router.dismissTo('/discover');
          }}
        />
      )}
      <Card>
        <Heading>Earnings and payouts</Heading>
        <Body muted>What each cycle brought, and the money we sent you.</Body>
        <Button
          label="See earnings and payouts"
          kind="secondary"
          onPress={() => {
            router.push('/payouts');
          }}
        />
      </Card>
    </Screen>
  );
}
