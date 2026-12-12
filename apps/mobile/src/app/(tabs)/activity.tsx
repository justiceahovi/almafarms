import { DepositRows, ReceiptRows } from '@/components/deposit-rows';
import { LoadState } from '@/components/load-state';
import { Body, Card, Screen, Title } from '@/components/ui';
import { useLoad } from '@/lib/use-load';
import type { Funding } from '@almafarms/shared';

export default function ActivityScreen() {
  const { data, error, reload } = useLoad<Funding>('me/funding');
  return (
    <Screen tab onRefresh={reload}>
      <Title>Activity</Title>
      {data ? (
        <Card>
          <ReceiptRows receipts={data.receipts} />
          <DepositRows deposits={data.deposits} />
          {data.receipts.length + data.deposits.length === 0 && (
            <Body muted>Nothing yet. Your deposits and investments will appear here.</Body>
          )}
        </Card>
      ) : (
        <LoadState error={error} retry={reload} />
      )}
    </Screen>
  );
}
