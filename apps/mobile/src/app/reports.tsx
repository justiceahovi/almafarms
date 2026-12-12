import { LoadState } from '@/components/load-state';
import { ReportRows } from '@/components/report-rows';
import { Body, Card, Screen, Title } from '@/components/ui';
import { useLoad } from '@/lib/use-load';
import type { Report } from '@almafarms/shared';

export default function ReportsScreen() {
  const { data, error, reload } = useLoad<Report[]>('me/reports');
  return (
    <Screen onRefresh={reload}>
      <Title>Farm reports</Title>
      {data ? (
        <Card>
          <ReportRows reports={data} />
          {data.length === 0 && (
            <Body muted>Nothing yet. News from the farms will appear here.</Body>
          )}
        </Card>
      ) : (
        <LoadState error={error} retry={reload} />
      )}
    </Screen>
  );
}
