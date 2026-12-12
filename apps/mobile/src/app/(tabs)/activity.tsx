import { DepositRows, ReceiptRows } from '@/components/deposit-rows';
import { InvestmentRows } from '@/components/investment-rows';
import { LoadState } from '@/components/load-state';
import { Body, Card, Heading, Screen, Title } from '@/components/ui';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import type { Funding, Investing } from '@almafarms/shared';

export default function ActivityScreen() {
  const money = useLoad<Funding>('me/funding');
  const investing = useLoad<Investing>('me/investing');
  const [hidden] = useHiddenBalance();
  const reload = () => Promise.all([money.reload(), investing.reload()]);
  const funding = money.data;
  const investments = investing.data?.investments;
  return (
    <Screen tab onRefresh={reload}>
      <Title>Activity</Title>
      {funding && investments ? (
        <>
          {investments.length > 0 && (
            <Card>
              <Heading>Investments</Heading>
              <InvestmentRows investments={investments} hidden={hidden} />
            </Card>
          )}
          <Card>
            <Heading>Deposits</Heading>
            <ReceiptRows receipts={funding.receipts} />
            <DepositRows deposits={funding.deposits} />
            {funding.receipts.length + funding.deposits.length === 0 && (
              <Body muted>Nothing yet. Your bank transfers will appear here.</Body>
            )}
          </Card>
        </>
      ) : (
        <LoadState error={money.error ?? investing.error} retry={reload} />
      )}
    </Screen>
  );
}
