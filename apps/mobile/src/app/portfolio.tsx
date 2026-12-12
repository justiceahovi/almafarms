import { InvestmentRows } from '@/components/investment-rows';
import { LoadState } from '@/components/load-state';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { byCycle, heldPlans, totalInvested } from '@/lib/invest';
import { session } from '@/lib/session';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import { type Investing, formatGhs } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { Linking } from 'react-native';

export default function PortfolioScreen() {
  const router = useRouter();
  const { data, error: loadError, reload } = useLoad<Investing>('me/investing');
  const { error, submit } = useSubmit();
  const [hidden] = useHiddenBalance();

  // The phone's browser shows the PDF, and can save or share it.
  const openAgreement = (id: string) =>
    submit(async () => {
      const { link } = await session.request<{ link: string }>(`me/investments/${id}/agreement`);
      await Linking.openURL(session.url(`agreements/${link}`));
    });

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
            onPress={({ id }) => void openAgreement(id)}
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
        <Body muted>Statements will appear here once it is decided how returns are paid.</Body>
      </Card>
    </Screen>
  );
}
