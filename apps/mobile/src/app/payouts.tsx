import { Badge } from '@/components/badge';
import { LoadState } from '@/components/load-state';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { formatDay } from '@/lib/input';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { type MyPayouts, formatGhs, formatRate, investmentNumber } from '@almafarms/shared';
import { useRouter } from 'expo-router';

export default function PayoutsScreen() {
  const router = useRouter();
  const { data, error, reload } = useLoad<MyPayouts>('me/payouts');
  const [hidden] = useHiddenBalance();
  const show = (pesewas: number) => (hidden ? 'Amount hidden' : formatGhs(pesewas));
  return (
    <Screen onRefresh={reload}>
      <Title>Earnings and payouts</Title>
      {!data && <LoadState error={error} retry={reload} />}
      {data && (
        <>
          <Card>
            <Heading>Money we sent you</Heading>
            {data.payouts.map((payout) => {
              const sent = payout.status === 'approved';
              const label = sent ? 'Paid' : 'Being checked';
              return (
                <Row
                  key={payout.id}
                  title={show(payout.amountPesewas)}
                  detail={`${payout.account}, ${formatDay(payout.paidOn)}\nReference ${payout.reference}`}
                  icon="bank"
                  status={label}
                >
                  <Badge tone={sent ? 'good' : 'warn'}>{label}</Badge>
                </Row>
              );
            })}
            {data.payouts.length === 0 && <Body muted>Nothing yet.</Body>}
            {data.canAdd && (
              <Button
                label={data.account ? 'Payout account' : 'Add a payout account'}
                kind={data.account ? 'link' : 'secondary'}
                onPress={() => {
                  router.push('/payout-account');
                }}
              />
            )}
          </Card>
          {data.statements.map((statement) => (
            <Card key={statement.id}>
              <Heading>{statement.cycleName}</Heading>
              <Body muted>Ended, and added to your balance on {formatDay(statement.at)}.</Body>
              <Row title={show(statement.capitalPesewas)} detail="Your investment, paid back" />
              <Row title={show(statement.earningsPesewas)} detail="Your earnings" />
              <Row
                title={show(statement.capitalPesewas + statement.earningsPesewas)}
                detail="Together"
              />
              <Heading>How it was calculated</Heading>
              {statement.lines.map((line) => (
                <Row
                  key={line.investmentId}
                  title={`${line.planName}, ${investmentNumber(line.number)}`}
                  detail={
                    hidden
                      ? `${formatRate(line.rateBasisPoints)} for the whole cycle`
                      : `${formatRate(line.rateBasisPoints)} of ${formatGhs(line.capitalPesewas)} is ${formatGhs(line.earningsPesewas)}`
                  }
                  icon="leaf"
                />
              ))}
            </Card>
          ))}
          {data.statements.length === 0 && (
            <Card>
              <Heading>Earnings</Heading>
              <Body muted>You get a statement here for each cycle, after it has ended.</Body>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
